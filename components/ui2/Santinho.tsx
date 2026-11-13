'use client';
import type { CSSProperties } from 'react';
import { OFFICE_LABEL, type CandOffice } from '@/lib/seats';

/** O "santinho": cartão do candidato (foto, número grande, partido e lema) — usado na candidatura, na lista de candidatos e na campanha. */
export function Santinho({ name, number, party, partyName, color, photo, office, uf, slogan, vice, status, compact }: { name: string; number: string; party: string; partyName?: string; color: string; photo?: string; office: CandOffice; uf?: string; slogan?: string; vice?: string; status?: string; compact?: boolean }) {
  const st: CSSProperties = { border: `1px solid ${color}66`, borderTop: `4px solid ${color}`, borderRadius: 14, background: 'var(--superficie, rgba(255,255,255,.04))', overflow: 'hidden', display: 'grid', gridTemplateColumns: compact ? '84px 1fr' : '112px 1fr', gap: 12, padding: 12 };
  return (
    <article style={st} aria-label={`Candidatura de ${name}`}>
      <div style={{ aspectRatio: '1', borderRadius: 10, overflow: 'hidden', background: `${color}33`, display: 'grid', placeItems: 'center', fontSize: 28, fontWeight: 800, color }}>{photo ? <img src={photo} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} referrerPolicy="no-referrer" /> : name.slice(0, 1)}</div>
      <div style={{ minWidth: 0, display: 'grid', gap: 2, alignContent: 'center' }}>
        <span className="mono" style={{ fontSize: 10.5, letterSpacing: '.14em', textTransform: 'uppercase', opacity: 0.7 }}>{OFFICE_LABEL[office]}{uf ? ` · ${uf}` : ''}{status ? ` · ${status}` : ''}</span>
        <b style={{ fontSize: compact ? 15 : 17, lineHeight: 1.15, overflowWrap: 'anywhere' }}>{name}</b>
        <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}><b className="mono" style={{ fontSize: compact ? 26 : 34, color, lineHeight: 1 }}>{number || '--'}</b><span className="mono" style={{ fontSize: 12, fontWeight: 700, color }} title={partyName}>{party}</span></span>
        {vice && <small style={{ opacity: 0.75 }}>Vice: {vice}</small>}
        {slogan && !compact && <small style={{ opacity: 0.85, fontStyle: 'italic' }}>“{slogan}”</small>}
      </div>
    </article>
  );
}
