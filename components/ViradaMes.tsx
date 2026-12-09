'use client';
import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { ELECTION_ID } from '@/lib/firebase';
import { brl, useEco } from '@/lib/useEco';
import { useRelogio } from '@/lib/useTempo';
import { useApuracao } from '@/lib/store';

const dif = (a: number, b: number, un: string, casas = 2) => { const d = a - b; return `${d >= 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(casas).replace('.', ',')}${un}`; };

/** Fechamento do mês: aparece uma vez por mês de jogo, para quem entra depois da virada. Mostra o que mudou no país e no bolso. */
function Detalhe({ mes, onClose }: { mes: number; onClose: () => void }) {
  const { ctx, p, patrimonio } = useEco();
  if (!ctx) return null;
  const novo = ctx.w.ind_at(Math.max(0, mes - 1)), velho = ctx.w.ind_at(Math.max(0, mes - 2)), linhas: [string, string, string][] = [
    ['Selic', `${novo.selic.toFixed(2).replace('.', ',')}%`, dif(novo.selic, velho.selic, ' p.p.')], ['Inflação (12 meses)', `${novo.inflacao.toFixed(2).replace('.', ',')}%`, dif(novo.inflacao, velho.inflacao, ' p.p.')],
    ['PIB', `${novo.pib.toFixed(2).replace('.', ',')}%`, dif(novo.pib, velho.pib, ' p.p.')], ['Desemprego', `${novo.desemprego.toFixed(2).replace('.', ',')}%`, dif(novo.desemprego, velho.desemprego, ' p.p.')],
    ['Dólar', brl(novo.cambio), dif(novo.cambio, velho.cambio, '', 2)], ['Salário mínimo', brl(novo.minimo, 0), novo.minimo > velho.minimo ? `▲ ${brl(novo.minimo - velho.minimo, 0)}` : '—'],
  ];
  return (
    <div className="vm" role="dialog" aria-modal="true" aria-label={`Fechamento do mês ${mes - 1}`} onClick={onClose}>
      <div className="vm__card" onClick={(e) => e.stopPropagation()}>
        <div className="vm__brilho" aria-hidden="true" />
        <small className="vm__eyebrow">O mês virou</small>
        <h2 className="vm__titulo">Começa o mês {mes}</h2>
        <p className="vm__sub">Salários, parcelas, aluguéis e juros do mês {mes - 1} foram liquidados. Veja o que mudou no país:</p>
        <ul className="vm__lista">{linhas.map(([k, v, d], i) => <li key={k} style={{ animationDelay: `${120 + i * 70}ms` }}><span>{k}</span><b>{v}</b><em>{d}</em></li>)}</ul>
        {p && <p className="vm__pat">Seu patrimônio agora: <b>{brl(patrimonio, 0)}</b></p>}
        <button type="button" className="btn-primary vm__ok" onClick={onClose}>Seguir o jogo</button>
      </div>
    </div>
  );
}
export function ViradaMes() {
  const { user } = useAuth(), { now } = useApuracao(), { r } = useRelogio(now || Date.now()), [mostrar, setMostrar] = useState<number | null>(null), key = user ? `jogo:mes:${ELECTION_ID}:${user.uid}` : '';
  useEffect(() => {
    if (!r || !key) return;
    try { const visto = Number(localStorage.getItem(key)); if (!localStorage.getItem(key)) localStorage.setItem(key, String(r.mes)); else if (r.mes > visto) setMostrar(r.mes); } catch { /* sem armazenamento */ }
  }, [r?.mes, key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (mostrar === null) return null;
  return <Detalhe mes={mostrar} onClose={() => { try { localStorage.setItem(key, String(mostrar)); } catch { /* ok */ } setMostrar(null); }} />;
}
