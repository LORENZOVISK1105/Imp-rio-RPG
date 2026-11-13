'use client';
import type { ReactNode } from 'react';
import { KIND, discordPayload, numeral, whatsappText, type Ato, type Site } from '@/lib/gabinete';

/** Markdown do Discord (só o que o governante usa): ## títulos, **negrito**, *itálico*, > citação, <t:…> datas. */
function inline(t: string, k: string): ReactNode[] {
  return t.split(/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|\*[^*]+\*|<t:\d+(?::[a-zA-Z])?>)/g).map((p, i) => {
    const lk = p.match(/^\[([^\]]+)\]\(([^)]+)\)$/); if (lk) return <a key={k + i} href={lk[2]} target="_blank" rel="noopener noreferrer" style={{ color: '#00a8fc' }}>{lk[1]}</a>;
    if (/^\*\*[^*]+\*\*$/.test(p)) return <b key={k + i}>{p.slice(2, -2)}</b>;
    if (/^\*[^*]+\*$/.test(p)) return <i key={k + i}>{p.slice(1, -1)}</i>;
    const m = p.match(/^<t:(\d+)(?::([a-zA-Z]))?>$/); if (m) { const d = new Date(Number(m[1]) * 1000); return <span key={k + i} style={{ background: 'rgba(88,101,242,.3)', borderRadius: 3, padding: '0 3px' }}>{m[2] === 'R' ? 'em breve' : m[2] === 't' ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleString('pt-BR', { dateStyle: m[2] === 'D' ? 'long' : 'full', timeStyle: m[2] === 'F' ? 'short' : undefined })}</span>; }
    return p;
  });
}
export function md(text: string): ReactNode {
  return text.split('\n').map((l, i) => l.startsWith('### ') ? <div key={i} style={{ fontWeight: 700, fontSize: 15, margin: '4px 0' }}>{inline(l.slice(4), `h3${i}`)}</div> : l.startsWith('## ') ? <div key={i} style={{ fontWeight: 800, fontSize: 18, margin: '4px 0' }}>{inline(l.slice(3), `h2${i}`)}</div> : l.startsWith('> ') ? <div key={i} style={{ borderLeft: '4px solid #4f545c', paddingLeft: 8 }}>{inline(l.slice(2), `q${i}`)}</div> : <div key={i} style={{ minHeight: l ? undefined : 8 }}>{inline(l, `p${i}`)}</div>);
}
/** Prévia fiel do embed do Discord (o que vai sair é exatamente o payload mostrado aqui). */
export function DiscordPreview({ ato, site }: { ato: Ato; site: Site }) {
  const pl = discordPayload(ato, site), e = pl.embeds[0], color = `#${e.color.toString(16).padStart(6, '0')}`;
  return (
    <div style={{ background: '#313338', color: '#dbdee1', borderRadius: 8, padding: 12, fontFamily: 'gg sans, "Segoe UI", system-ui, sans-serif', fontSize: 14, lineHeight: 1.4 }} aria-label="Prévia do Discord">
      <div style={{ display: 'flex', gap: 10 }}>
        <img src="/logo.png" alt="" width={40} height={40} style={{ borderRadius: '50%', background: '#1e1f22' }} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div><b style={{ color: '#fff' }}>{pl.username}</b> <span style={{ background: '#5865f2', color: '#fff', fontSize: 10, borderRadius: 3, padding: '1px 4px', fontWeight: 700 }}>APP</span> <small style={{ opacity: 0.6 }}>hoje</small></div>
          <div style={{ marginTop: 4, display: 'grid', gridTemplateColumns: 'auto', maxWidth: 520, background: '#2b2d31', borderLeft: `4px solid ${color}`, borderRadius: 4, padding: '8px 12px 12px', gap: 6 }}>
            {e.author && <div style={{ fontSize: 12, fontWeight: 600, display: 'flex', gap: 6, alignItems: 'center' }}><img src="/logo.png" alt="" width={20} height={20} style={{ borderRadius: '50%' }} />{e.author.name}</div>}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'space-between' }}>
              <div style={{ minWidth: 0 }}>
                {e.title && <div style={{ fontWeight: 700, color: '#00a8fc', fontSize: 16, marginBottom: 4 }}>{e.title}</div>}
                <div style={{ fontSize: 13.5, overflowWrap: 'anywhere' }}>{md(e.description)}</div>
              </div>
              {e.thumbnail && <img src={ato.pessoa?.photo || e.thumbnail.url} alt="" width={72} height={72} style={{ borderRadius: 6, objectFit: 'cover', flex: 'none' }} />}
            </div>
            {e.fields && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 8 }}>{e.fields.map((f, i) => <div key={i} style={{ gridColumn: f.inline ? 'span 1' : '1 / -1' }}><div style={{ fontSize: 12, fontWeight: 700, color: '#fff' }}>{f.name}</div><div style={{ fontSize: 13 }}>{md(f.value)}</div></div>)}</div>}
            {e.image && <img src={e.image.url} alt="" style={{ maxWidth: '100%', borderRadius: 4 }} />}
            <div style={{ fontSize: 11.5, opacity: 0.75 }}>{e.footer?.text}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
function waLine(l: string, i: number): ReactNode {
  return <div key={i} style={{ minHeight: l ? undefined : 8, overflowWrap: 'anywhere' }}>{l.split(/(\*[^*\n]+\*|_[^_\n]+_)/g).map((p, j) => /^\*[^*]+\*$/.test(p) ? <b key={j}>{p.slice(1, -1)}</b> : /^_[^_]+_$/.test(p) ? <i key={j}>{p.slice(1, -1)}</i> : p)}</div>;
}
function wa(text: string): ReactNode[] {
  const out: ReactNode[] = []; let mono: string[] | null = null;
  text.split('\n').forEach((l, i) => {
    if (l.startsWith('```')) { const inline = l.length > 3 && l.endsWith('```') && l.length > 6; if (inline) { out.push(<code key={i} style={{ fontFamily: 'monospace', fontSize: 12 }}>{l.slice(3, -3)}</code>); return; } if (mono) { out.push(<pre key={i} style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12, background: 'rgba(0,0,0,.25)', borderRadius: 6, padding: 8, margin: '4px 0', overflowX: 'auto' }}>{mono.join('\n')}</pre>); mono = null; } else mono = []; return; }
    if (mono) mono.push(l); else out.push(waLine(l, i));
  });
  return out;
}
/** Prévia da mensagem do WhatsApp (balão verde, com a formatação do próprio WhatsApp). */
export function WhatsAppPreview({ ato, site }: { ato: Ato; site: Site }) {
  return (
    <div style={{ background: '#0b141a', borderRadius: 8, padding: 12 }} aria-label="Prévia do WhatsApp">
      <div style={{ marginLeft: 'auto', maxWidth: 420, background: '#005c4b', color: '#e9edef', borderRadius: '10px 0 10px 10px', padding: '8px 10px 4px', fontSize: 13.5, lineHeight: 1.4, fontFamily: 'system-ui, sans-serif' }}>{wa(whatsappText(ato, site))}<div style={{ textAlign: 'right', fontSize: 10.5, opacity: 0.6 }}>{new Date(ato.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} ✓✓</div></div>
    </div>
  );
}
