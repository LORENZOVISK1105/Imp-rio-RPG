'use client';
import { useMemo } from 'react';
import { indSeries } from '@/lib/eco/world';
import { useAuth } from '@/lib/auth';
import { brl, brlK, useEco, useNews, useRank } from '@/lib/useEco';
import { defaultCfg } from '@/lib/eco/world';
import { Cartao, Vazio } from '@/components/ui2/kit';
import { EcoPage, Num, Spark } from '@/components/eco/kit';

const FALLBACK = defaultCfg(0, { seed: 'x' });
const MEDAL = ['🥇', '🥈', '🥉'];
/** MERCADO — os indicadores do país (PIB, Selic, inflação, desemprego, câmbio, salário mínimo, Ibovespa), o ranking dos mais ricos e as notícias. */
export default function Mercado() { return <EcoPage titulo="Mercado e indicadores">{(e) => <Painel e={e} />}</EcoPage>; }
function Painel({ e }: { e: ReturnType<typeof useEco> }) {
  const { user } = useAuth(), rank = useRank(), news = useNews(25), { ctx, cfg, shocks } = e, serie = useSerie(cfg ?? FALLBACK, shocks, ctx?.w.month ?? 0);
  return (
    <>
      {(() => {
        if (!ctx || !cfg) return null;
        const m = ctx.w.month, cur = ctx.w.ind, prev = ctx.w.ind_at(Math.max(0, m - 1));
        const cards: [string, number, number, string, (v: number) => string, boolean][] = [
          ['Selic', cur.selic, prev.selic, 'Juros básicos: empréstimo e CDB acompanham', (v) => `${v.toFixed(2).replace('.', ',')}% a.a.`, true], ['Inflação', cur.inflacao, prev.inflacao, 'Sobe o custo de vida e os preços', (v) => `${v.toFixed(2).replace('.', ',')}% a.a.`, true],
          ['PIB', cur.pib, prev.pib, 'Crescimento: empresas, bolsa e turnos pagam mais', (v) => `${v.toFixed(2).replace('.', ',')}%`, false], ['Desemprego', cur.desemprego, prev.desemprego, 'Pesa na avaliação do governo', (v) => `${v.toFixed(2).replace('.', ',')}%`, true],
          ['Dólar', cur.cambio, prev.cambio, 'Câmbio R$ por US$', (v) => brl(v), true], ['Salário mínimo', cur.minimo, prev.minimo, 'Base do custo de vida', (v) => brl(v, 0), false], ['Ibovespa', cur.ibov, prev.ibov, 'Índice da bolsa', (v) => v.toLocaleString('pt-BR'), false],
        ];
        const chave = ['selic', 'inflacao', 'pib', 'desemprego', 'cambio', 'minimo', 'ibov'] as const;
        const max = rank[0]?.pat || 1;
        return (
          <>
            <p className="mono" style={{ opacity: 0.75, marginBottom: 8 }}>Mês do jogo {m + 1} · os indicadores mudam todo mês e afetam o seu bolso, a bolsa, o humor do eleitor e a eleição.</p>
            <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 220px), 1fr))', marginBottom: 14 }}>
              {cards.map(([n, v, pv, nota, f, badUp], i) => { const d = v - pv, bad = badUp ? d > 0 : d < 0; return (
                <div key={n} className="cartao-jogo eco-row" style={{ padding: 14, display: 'grid', gap: 4, animationDelay: `${i * 50}ms` }}>
                  <small className="rotulo">{n.toUpperCase()}</small><b className="mono" style={{ fontSize: 26 }}>{f(v)}</b>
                  <small className="mono" style={{ color: d === 0 ? '#94a3b8' : bad ? '#ef4444' : '#22c55e' }}>{d >= 0 ? '▲' : '▼'} {Math.abs(d).toFixed(2).replace('.', ',')} no mês</small>
                  <Spark data={serie.map((s) => s[chave[i]])} w={200} h={40} color="#60a5fa" /><small style={{ opacity: 0.65 }}>{nota}</small></div>); })}
            </div>
            <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 320px), 1fr))', alignItems: 'start' }}>
              <Cartao titulo="Os mais ricos do RP" rotulo={`${rank.length} jogador(es)`}>
                {rank.length === 0 ? <Vazio icone="i-trofeu">Ninguém no ranking ainda.</Vazio> : <ol style={{ display: 'grid', gap: 8 }}>{rank.slice(0, 20).map((r, i) => (
                  <li key={r.uid} className="eco-row" style={{ display: 'grid', gap: 3, padding: '6px 8px', borderRadius: 10, background: r.uid === user?.uid ? 'rgba(34,197,94,.12)' : undefined, animationDelay: `${i * 40}ms` }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}><b style={{ width: 28 }}>{MEDAL[i] ?? `${i + 1}º`}</b><b style={{ flex: 1 }}>{r.name}{r.cargo ? <small style={{ opacity: 0.6 }}> · {r.cargo}</small> : null}{r.preso ? ' 🚨' : ''}</b><b className="mono">{brlK(r.pat)}</b></div>
                    <span style={{ height: 6, borderRadius: 3, background: 'rgba(128,128,128,.2)', overflow: 'hidden' }}><span style={{ display: 'block', width: `${Math.max(2, (Math.max(0, r.pat) / max) * 100)}%`, height: '100%', background: i === 0 ? '#facc15' : '#22c55e', transition: 'width 1s' }} /></span></li>))}</ol>}
              </Cartao>
              <Cartao titulo="Notícias" rotulo="Economia e escândalos">{news.length === 0 ? <Vazio icone="i-jornal">Sem notícias.</Vazio> : <ul style={{ display: 'grid', gap: 8 }}>{news.map((n) => <li key={n.k} style={{ borderLeft: `3px solid ${n.kind === 'vazou' || n.kind === 'preso' ? '#ef4444' : '#22c55e'}`, paddingLeft: 10 }}>{n.text}<br /><small className="mono" style={{ opacity: 0.5 }}>{new Date(n.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</small></li>)}</ul>}</Cartao>
            </div>
          </>
        );
      })()}
    </>
  );
}
const useSerie = (cfg: Parameters<typeof indSeries>[0], shocks: Parameters<typeof indSeries>[1], m: number) => useMemo(() => indSeries(cfg, shocks, m).slice(-12), [cfg, shocks, m]);
