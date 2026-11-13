'use client';
import { Fragment, forwardRef, useState, type ReactNode } from 'react';
import { fmtDay, fmtPctNum, fmtPeriod } from '@/lib/format';
import { INSTITUTE, type Block, type Poll, type PollItem } from '@/lib/polls';
import { STATES } from '@/lib/states';

export const POLL_W = 960;
const ACCENT: Record<string, string> = { datafolha: '#1260a8', quaest: '#e8622c', ipec: '#0a7a5b', atlasintel: '#c81e3a', parana: '#1b6e3c', poderdata: '#6d3fd0' };
const OFFICE = { presidente: 'Presidente', governador: 'Governador', senador: 'Senador' } as const;

/** Foto do candidato (ou a inicial se a foto não carregar — importante para o PNG exportado não sair com imagem quebrada). */
function Avatar({ item, size = 56 }: { item: Pick<PollItem, 'label' | 'color' | 'photo'>; size?: number }) {
  const [bad, setBad] = useState(false);
  return (
    <div className="grid shrink-0 place-items-center overflow-hidden rounded-full font-extrabold text-white" style={{ width: size, height: size, background: item.color, fontSize: size / 2.3, boxShadow: `0 0 0 3px #fff, 0 0 0 5px ${item.color}55` }}>
      {item.photo && !bad ? <img data-external="1" crossOrigin="anonymous" src={item.photo} alt="" className="h-full w-full object-cover" onError={() => setBad(true)} /> : item.label.replace(/^(Dr\.|Dra\.|Delegad[oa]|Coronel|Professora)\s/, '')[0]}
    </div>
  );
}

/** Moldura de TODA pesquisa: faixa do instituto, título, pergunta exata do questionário e a FICHA TÉCNICA (o que a lei exige divulgar). */
function Frame({ poll, title, subtitle, question, children, ficha = true, innerRef }: { poll: Poll; title: string; subtitle: string; question?: string; children: ReactNode; ficha?: boolean; innerRef?: React.Ref<HTMLDivElement> }) {
  const inst = INSTITUTE[poll.instituteId], accent = ACCENT[poll.instituteId] ?? '#1260a8', where = poll.uf ? STATES[poll.uf].name : 'Brasil';
  const row = (k: string, v: ReactNode) => <div className="flex gap-2 text-[13px] leading-snug"><span className="w-36 shrink-0 font-semibold text-slate-500">{k}</span><span className="text-slate-800">{v}</span></div>;
  return (
    <div ref={innerRef} style={{ width: POLL_W, fontFamily: 'var(--font-sans), system-ui, sans-serif' }} className="overflow-hidden bg-white text-slate-900">
      <div className="flex items-center justify-between px-10 py-5 text-white" style={{ background: `linear-gradient(100deg, ${accent}, ${accent}dd)` }}>
        <div className="flex items-baseline gap-4"><span className="text-4xl font-extrabold tracking-tight">{inst.name}</span><span className="text-[11px] font-bold tracking-[0.32em] opacity-90">PESQUISA ELEITORAL</span></div>
        <div className="text-right text-[12px] font-semibold leading-tight opacity-95">Registrada no TSE<br />{poll.registry}</div>
      </div>
      <div className="px-10 pt-8">
        <p className="text-[12px] font-bold tracking-[0.25em]" style={{ color: accent }}>{where.toUpperCase()} · {OFFICE[poll.office].toUpperCase()}{poll.round === 2 ? ' · 2º TURNO' : ''}</p>
        <h2 className="mt-1 text-[40px] font-extrabold leading-[1.05] tracking-tight">{title}</h2>
        <p className="mt-1 text-[15px] text-slate-500">{subtitle}</p>
        {question && <p className="mt-4 rounded-xl border-l-4 bg-slate-50 px-5 py-3 text-[15px] italic text-slate-600" style={{ borderColor: accent }}>“{question}”</p>}
      </div>
      <div className="px-10 py-7">{children}</div>
      {ficha ? (
        <div className="border-t border-slate-200 bg-slate-50 px-10 py-5">
          <p className="mb-3 text-[11px] font-bold tracking-[0.25em] text-slate-500">FICHA TÉCNICA</p>
          <div className="grid grid-cols-2 gap-x-10 gap-y-1.5">
            {row('Registro no TSE', `${poll.registry} (registrada em ${fmtDay(poll.registeredAt)})`)}{row('Contratante', poll.contractor)}
            {row('Entrevistados', `${poll.n.toLocaleString('pt-BR')} eleitores com 16 anos ou mais`)}{row('Margem de erro', poll.marginText)}
            {row('Nível de confiança', `${poll.confidence}%`)}{row('Período de coleta', fmtPeriod(poll.fieldStart, poll.fieldEnd))}
            {row('Abrangência', `${poll.municipalities.toLocaleString('pt-BR')} municípios${poll.uf ? ` de ${STATES[poll.uf].name}` : ' em todas as regiões do país'}`)}{row('Método', inst.methodText)}
            {row('Ponderação', inst.weighting)}{inst.audit && row('Controle de qualidade', inst.audit)}
          </div>
        </div>
      ) : null}
      <div className="flex items-center justify-between border-t border-slate-200 px-10 py-3 text-[11px] text-slate-400"><span>Pesquisa fictícia de RP — não é uma pesquisa real do {inst.name}.</span><span>Justiça Eleitoral RP · Studio Multiverso BR</span></div>
    </div>
  );
}

const Delta = ({ d, margin }: { d?: number; margin: number }) => d === undefined ? null : (
  <span className="w-16 text-left text-[15px] font-bold tabular-nums" style={{ color: d === 0 ? '#64748b' : Math.abs(d) <= margin ? '#64748b' : d > 0 ? '#16a34a' : '#dc2626' }} title="Variação sobre a pesquisa anterior (cinza = dentro da margem de erro)">{d === 0 ? '=' : `${d > 0 ? '▲ +' : '▼ '}${fmtPctNum(d, Number.isInteger(d) ? 0 : 1)}`}</span>
);

function Bars({ poll, items, dec, color }: { poll: Poll; items: PollItem[]; dec: 0 | 1; color?: string }) {
  const max = Math.max(...items.map((i) => i.pct), 1);
  return (
    <div className="space-y-4">
      {items.map((it) => (
        <div key={it.id} className="flex items-center gap-4">
          <Avatar item={it} />
          <div className="w-52 shrink-0"><div className="text-[19px] font-bold leading-tight">{it.label}</div><div className="text-[12px] font-semibold text-slate-400">{it.party}</div></div>
          <div className="relative h-8 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${Math.max(2, (it.pct / (max * 1.12)) * 100)}%`, background: color ?? it.color }} /></div>
          <div className="w-24 text-right text-[34px] font-extrabold leading-none tabular-nums">{fmtPctNum(it.pct, dec)}<span className="text-xl text-slate-400">%</span></div>
          <Delta d={it.delta} margin={poll.margin} />
        </div>
      ))}
    </div>
  );
}
const Extras = ({ rows, dec }: { rows: { label: string; pct: number }[]; dec: 0 | 1 }) => (
  <div className="mt-6 grid grid-cols-2 gap-x-10 gap-y-2 border-t border-slate-200 pt-4">{rows.map((e) => <div key={e.label} className="flex items-baseline justify-between text-[16px]"><span className="text-slate-500">{e.label}</span><b className="text-xl tabular-nums">{fmtPctNum(e.pct, dec)}%</b></div>)}</div>
);

/** Cartão de UM bloco do questionário (estimulada, espontânea, rejeição ou um cenário de 2º turno). */
export const BlockCard = forwardRef<HTMLDivElement, { poll: Poll; block: Block }>(function BlockCard({ poll, block }, ref) {
  const dec = INSTITUTE[poll.instituteId].decimals, head = block.key.startsWith('segundo'), hasDelta = block.items.some((i) => i.delta !== undefined);
  return (
    <Frame innerRef={ref} poll={poll} title={block.title} subtitle={block.subtitle} question={block.question}>
      {head ? (
        <div>
          <div className="flex items-center justify-between">
            {block.items.map((it, i) => <div key={it.id} className={`flex items-center gap-4 ${i ? 'flex-row-reverse text-right' : ''}`}><Avatar item={it} size={84} /><div><div className="text-2xl font-extrabold">{it.label}</div><div className="text-sm font-semibold text-slate-400">{it.party}</div></div></div>)}
          </div>
          <div className="mt-5 flex h-14 overflow-hidden rounded-full">{block.items.map((it) => <div key={it.id} className="grid place-items-center text-3xl font-extrabold text-white" style={{ width: `${it.pct}%`, background: it.color }}>{fmtPctNum(it.pct, dec)}%</div>)}<div className="bg-slate-200" style={{ flex: 1 }} /></div>
          <Extras rows={block.extras} dec={dec} />
        </div>
      ) : (
        <div className={block.valid ? 'grid grid-cols-[1fr_230px] gap-8' : ''}>
          <div><Bars poll={poll} items={block.items} dec={dec} color={block.key === 'rejeicao' ? '#e11d48' : undefined} /><Extras rows={block.extras} dec={dec} />{hasDelta && poll.trendNote && <p className="mt-4 text-[12px] text-slate-400">▲▼ {poll.trendNote}. Cinza: oscilação dentro da margem de erro.</p>}</div>
          {block.valid && (
            <div className="rounded-2xl bg-slate-50 p-5"><p className="text-[11px] font-bold tracking-[0.2em] text-slate-500">VOTOS VÁLIDOS</p><p className="mb-3 text-[12px] text-slate-400">sem brancos, nulos e indecisos</p>
              {block.valid.map((v) => <div key={v.id} className="flex items-center justify-between border-b border-slate-200 py-2 last:border-0"><span className="flex items-center gap-2 text-[14px] font-semibold"><i className="h-3 w-3 rounded-full" style={{ background: v.color }} />{v.label.split(' ').slice(-1)[0]}</span><b className="text-xl tabular-nums">{fmtPctNum(v.pct, dec)}%</b></div>)}
            </div>
          )}
        </div>
      )}
    </Frame>
  );
});

/** Cruzamento por segmento (sexo, idade, escolaridade, renda, região, religião): a tabela clássica que sai junto da pesquisa. */
export const SegCard = forwardRef<HTMLDivElement, { poll: Poll }>(function SegCard({ poll }, ref) {
  return (
    <Frame innerRef={ref} poll={poll} title="Intenção de voto por segmento" subtitle="Estimulada e única, em % · cada linha soma 100% com brancos, nulos e indecisos" question={undefined}>
      <table className="w-full text-[14px]">
        <thead><tr className="border-b-2 border-slate-200 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500"><th className="py-2">Segmento</th><th className="py-2 text-right">Entrev.</th>{poll.seg.cols.map((c) => <th key={c.id} className="py-2 text-right"><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: c.color }} />{c.label.split(' ').slice(-1)[0]}</th>)}<th className="py-2 text-right">Não sabe</th></tr></thead>
        <tbody>
          {poll.seg.tables.map((t) => (
            <Fragment key={t.key}><tr className="bg-slate-100"><td colSpan={3 + poll.seg.cols.length} className="px-2 py-1.5 text-[11px] font-extrabold uppercase tracking-widest text-slate-600">{t.label}</td></tr>
              {t.rows.map((r) => { const top = Math.max(...r.values); return <tr key={`${t.key}${r.cat}`} className="border-b border-slate-100"><td className="py-1.5 pl-2 font-medium">{r.cat}</td><td className="py-1.5 text-right tabular-nums text-slate-400">{r.n}</td>{r.values.map((v, i) => <td key={i} className={`py-1.5 text-right tabular-nums ${v === top ? 'font-extrabold' : 'text-slate-600'}`} style={v === top ? { color: poll.seg.cols[i].color } : undefined}>{v}</td>)}<td className="py-1.5 text-right tabular-nums text-slate-400">{r.ns}</td></tr>; })}</Fragment>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-[12px] text-slate-400">Certeza do voto: {poll.certeza.decided}% dos que escolheram candidato dizem estar totalmente decididos; {poll.certeza.mayChange}% ainda podem mudar de voto.</p>
    </Frame>
  );
});

/** Evolução da intenção de voto ao longo das pesquisas publicadas (linha por candidato). */
export const TrendCard = forwardRef<HTMLDivElement, { polls: Poll[] }>(function TrendCard({ polls }, ref) {
  const list = [...polls].sort((a, b) => a.createdAt - b.createdAt), last = list[list.length - 1], first = list[0].blocks[0];
  const W = 860, H = 340, pad = { l: 44, r: 150, t: 16, b: 38 }, ids = first.items.map((i) => i.id);
  const series = ids.map((id) => ({ id, item: last.blocks[0].items.find((i) => i.id === id) ?? first.items.find((i) => i.id === id)!, pts: list.map((p) => p.blocks[0].items.find((i) => i.id === id)?.pct ?? null) }));
  const max = Math.max(10, ...series.flatMap((s) => s.pts.filter((v): v is number => v !== null))) * 1.1, x = (i: number) => pad.l + (list.length === 1 ? 0.5 : i / (list.length - 1)) * (W - pad.l - pad.r), y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  return (
    <Frame innerRef={ref} poll={last} title="Evolução da intenção de voto" subtitle={`Estimulada, em % · ${list.length} pesquisa${list.length > 1 ? 's' : ''} publicada${list.length > 1 ? 's' : ''}`} ficha={false}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Evolução da intenção de voto">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => <g key={t}><line x1={pad.l} x2={W - pad.r} y1={y(max * t)} y2={y(max * t)} stroke="#e2e8f0" /><text x={pad.l - 8} y={y(max * t)} dy="0.35em" textAnchor="end" fontSize="12" fill="#94a3b8">{Math.round(max * t)}%</text></g>)}
        {list.map((p, i) => <text key={p.id} x={x(i)} y={H - 12} textAnchor="middle" fontSize="12" fill="#64748b">{fmtDay(p.createdAt).slice(0, 5)}</text>)}
        {series.map((s) => { const pts = s.pts.map((v, i) => (v === null ? null : [x(i), y(v)] as const)).filter(Boolean) as (readonly [number, number])[]; const end = pts[pts.length - 1];
          return <g key={s.id}><polyline fill="none" stroke={s.item.color} strokeWidth={3.5} strokeLinejoin="round" points={pts.map((q) => q.join(',')).join(' ')} />{pts.map((q, i) => <circle key={i} cx={q[0]} cy={q[1]} r={5} fill="#fff" stroke={s.item.color} strokeWidth={3} />)}
            {end && <text x={end[0] + 12} y={end[1]} dy="0.35em" fontSize="14" fontWeight="700" fill={s.item.color}>{s.item.label.split(' ').slice(-1)[0]} {fmtPctNum(s.pts[s.pts.length - 1] ?? 0, 0)}%</text>}</g>; })}
      </svg>
      <p className="mt-2 text-[12px] text-slate-400">Compilado das pesquisas publicadas neste site; institutos: {[...new Set(list.map((p) => INSTITUTE[p.instituteId].name))].join(', ')}.</p>
    </Frame>
  );
});
