'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { alvo, dueDiligence, janelas, macroMesa, MESA, multiploJusto, premioMaximo, RODADAS, rodada, seedMesa, valorJusto, vendedor, type Avaliacao, type Faixa, type Respostas } from '@/lib/eco/mesa';
import { brl } from '@/lib/useEco';
import { parseNum } from '@/components/eco/kit';

const FAIXA: Record<Faixa, { cor: string; icone: string }> = { perda: { cor: '#ef4444', icone: '💥' }, parcial: { cor: '#f97316', icone: '📉' }, baixo: { cor: '#eab308', icone: '🤝' }, cheio: { cor: '#22c55e', icone: '✅' }, bom: { cor: '#38bdf8', icone: '🚀' }, perfeito: { cor: '#facc15', icone: '👑' } };
type Fase = 'briefing' | 'dd' | 'val' | 'neg' | 'fech' | 'enviando' | 'fim';
export interface MesaProps { nome: string; ultimo: number; selic: number; pib: number; conta: number; onCancel: () => void; onSubmit: (r: Respostas) => Promise<{ ok: boolean; error?: string; out?: Record<string, unknown> }> }
const mm = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const mi = (v: number) => `R$ ${(v / 1e6).toFixed(1).replace('.', ',')} mi`;

/** Cronômetro regressivo que dispara `fim` uma única vez */
function useRegressivo(seg: number, ativo: boolean, fim: () => void) {
  const [r, setR] = useState(seg), f = useRef(fim); f.current = fim;
  useEffect(() => { if (!ativo) return; setR(seg); const t0 = Date.now(), id = setInterval(() => { const x = Math.max(0, seg - Math.floor((Date.now() - t0) / 1000)); setR(x); if (x === 0) { clearInterval(id); f.current(); } }, 250); return () => clearInterval(id); }, [seg, ativo]);
  return r;
}
const Barra = ({ p, cor = '#a855f7' }: { p: number; cor?: string }) => <div style={{ height: 8, borderRadius: 4, background: 'rgba(255,255,255,.1)', overflow: 'hidden' }}><div style={{ width: `${Math.max(0, Math.min(100, p * 100))}%`, height: '100%', background: cor, transition: 'width .4s' }} /></div>;
const Passo = ({ n, atual }: { n: number; atual: number }) => <div className="mesa__passos" aria-label={`Fase ${atual + 1} de ${n}`}>{['Due diligence', 'Valuation', 'Negociação', 'Fechamento'].map((t, i) => <span key={t} className={i < atual ? 'ok' : i === atual ? 'on' : ''}><b>{i + 1}</b>{t}</span>)}</div>;

export function Mesa({ nome, ultimo: ult0, selic: selic0, pib, conta, onCancel, onSubmit }: MesaProps) {
  // a operação é congelada na abertura: a semente e a Selic não mudam no meio do jogo (o motor usa a mesma semente)
  const [ultimo] = useState(ult0), [selic] = useState(selic0);
  const seed = useMemo(() => seedMesa(nome, ultimo), [nome, ultimo]), dd = useMemo(() => dueDiligence(seed), [seed]), a = dd.alvo, justo = useMemo(() => valorJusto(alvo(seed), selic), [seed, selic]), vend = useMemo(() => vendedor(seed, justo), [seed, justo]), jan = useMemo(() => janelas(seed), [seed]);
  const [fase, setFase] = useState<Fase>('briefing'), [sel, setSel] = useState<number[]>([]), [oferta, setOferta] = useState(''), [neg, setNeg] = useState<number[]>([]), [lanc, setLanc] = useState(''), [hist, setHist] = useState<{ o: number; txt: string; cor: string }[]>([]), [fech, setFech] = useState<number[]>([]), [res, setRes] = useState<{ ok: boolean; error?: string; out?: Record<string, unknown> } | null>(null);
  const resp = useRef<Respostas>({ dd: [], oferta: 0, neg: [], fech: [] }), negFim = useRef(false), enviado = useRef(false);
  const idx = fase === 'dd' ? 0 : fase === 'val' ? 1 : fase === 'neg' ? 2 : fase === 'fech' ? 3 : 0, macro = macroMesa(pib, selic);
  const enviar = async (r: Respostas) => { if (enviado.current) return; enviado.current = true; setFase('enviando'); setRes(await onSubmit(r)); setFase('fim'); };
  // 1) DD
  const tDD = useRegressivo(75, fase === 'dd', () => { resp.current.dd = sel; setFase('val'); });
  const confirmarDD = () => { resp.current.dd = sel; setFase('val'); };
  // 2) valuation
  const tVal = useRegressivo(90, fase === 'val', () => { resp.current.oferta = parseNum(oferta); setFase('neg'); });
  // 3) negociação
  const tNeg = useRegressivo(120, fase === 'neg', () => { if (!negFim.current) { negFim.current = true; resp.current.neg = neg; setFase('fech'); } });
  const ofertar = () => {
    const o = Math.round(parseNum(lanc)); if (!(o > 0) || negFim.current) return; const k = neg.length, r = rodada(vend, k, o, seed), n2 = [...neg, o];
    setNeg(n2); setLanc('');
    if (r.aceita) { setHist((h) => [...h, { o, txt: `Aceito! Negócio fechado por ${brl(o, 0)}.`, cor: '#22c55e' }]); negFim.current = true; resp.current.neg = n2; setTimeout(() => setFase('fech'), 1400); }
    else if (r.saiu) { setHist((h) => [...h, { o, txt: 'O vendedor se ofendeu e saiu da mesa. Sem acordo.', cor: '#ef4444' }]); negFim.current = true; resp.current.neg = n2; setTimeout(() => setFase('fech'), 1600); }
    else if (k + 1 >= RODADAS) { setHist((h) => [...h, { o, txt: 'Fim das rodadas sem acordo.', cor: '#ef4444' }]); negFim.current = true; resp.current.neg = n2; setTimeout(() => setFase('fech'), 1400); }
    else setHist((h) => [...h, { o, txt: `Contraproposta: ${brl(r.contra, 0)}`, cor: '#eab308' }]);
  };
  // 4) fechamento
  const [i, setI] = useState(0), [pos, setPos] = useState(0), t0 = useRef(0), posRef = useRef(0), [fb, setFb] = useState('');
  useEffect(() => {
    if (fase !== 'fech' || i >= jan.length) return; t0.current = performance.now(); let raf = 0;
    const f = (t: number) => { const p = Math.min(1, (t - t0.current) / jan[i].dur); posRef.current = p; setPos(p); if (p >= 1) { assinar(true); return; } raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf);
  }, [fase, i]); // eslint-disable-line react-hooks/exhaustive-deps
  function assinar(estourou = false) {
    if (fase !== 'fech' || i >= jan.length) return; const p = estourou ? NaN : posRef.current, n = [...fech, p], d = estourou ? 9 : Math.abs(p - jan[i].alvo);
    setFb(estourou ? 'Perdeu a janela' : d <= jan[i].larg * 0.4 ? 'Na mosca!' : d <= jan[i].larg ? 'Dentro' : 'Fora da janela'); setFech(n);
    if (i + 1 >= jan.length) { resp.current.fech = n.map((x) => (Number.isFinite(x) ? x : -1)); setTimeout(() => void enviar({ ...resp.current }), 700); } else setTimeout(() => { setFb(''); setI(i + 1); }, 650);
  }
  useEffect(() => { if (fase !== 'fech') return; const k = (e: KeyboardEvent) => { if (e.code === 'Space') { e.preventDefault(); assinar(); } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }); // eslint-disable-line react-hooks/exhaustive-deps

  const av = res?.out as (Avaliacao & { faixa: Faixa; liquido: number; rotulo: string }) | undefined;
  return (
    <div className="mesa" role="dialog" aria-modal="true" aria-label="Mesa de Operações">
      <div className="mesa__card">
        <header className="mesa__topo"><div><small>MESA DE OPERAÇÕES</small><h2>Aquisição de {a.nome}</h2></div>{fase !== 'enviando' && fase !== 'fim' && <button type="button" className="botao botao--pequeno" onClick={() => { if (fase === 'briefing' || confirm('Abandonar a operação? Você perde a margem de R$ ' + MESA.margem.toLocaleString('pt-BR') + '?')) { if (fase !== 'briefing' && !enviado.current) { void enviar({ dd: [], oferta: 0, neg: [], fech: [] }); } else onCancel(); } }}>{fase === 'briefing' ? 'Fechar' : 'Abandonar'}</button>}</header>
        {fase !== 'briefing' && fase !== 'enviando' && fase !== 'fim' && <Passo n={4} atual={idx} />}

        {fase === 'briefing' && (
          <div className="mesa__corpo">
            <p className="mesa__lead">Um fundo quer comprar a <b>{a.nome}</b> ({a.setor}). Você conduz a operação em <b>4 fases</b> — uma fase fraca derruba o negócio inteiro.</p>
            <div className="mesa__grid">
              <div><small>RECEITA</small><b>{mi(a.receita)}</b></div><div><small>EBITDA</small><b>{mi(a.ebitda)}</b></div><div><small>DÍVIDA LÍQUIDA</small><b>{mi(a.dividaLiquida)}</b></div><div><small>SELIC HOJE</small><b>{selic.toFixed(2).replace('.', ',')}%</b></div>
            </div>
            <ul className="mesa__regras">
              <li>💼 <b>Margem de operação:</b> {brl(MESA.margem, 0)} ficam em jogo. Nota abaixo de 0,70 perde parte ou toda a margem.</li>
              <li>🏆 <b>Prêmio:</b> de {brl(Math.round(MESA.base * macro * 0.25), 0)} até <b>{brl(premioMaximo({ pib, selic }), 0)}</b> numa operação perfeita (a economia {macro >= 1 ? 'aquecida' : 'fria'} muda o valor: PIB {pib.toFixed(1).replace('.', ',')}% · Selic {selic.toFixed(2).replace('.', ',')}%).</li>
              <li>⏱ Cada fase tem tempo. Depois da operação a mesa só reabre em {MESA.cd / 3600} h.</li>
            </ul>
            {conta < MESA.margem ? <p className="mesa__erro">Você precisa de {brl(MESA.margem, 0)} na conta (tem {brl(conta, 0)}).</p> : <button type="button" className="btn-primary mesa__go" onClick={() => setFase('dd')}>Aceitar a operação</button>}
          </div>
        )}

        {fase === 'dd' && (
          <div className="mesa__corpo">
            <div className="mesa__tempo"><span>⏱ {mm(tDD)}</span><Barra p={tDD / 75} /></div>
            <p>Há <b>3 bandeiras vermelhas</b> escondidas neste balanço. Marque as linhas suspeitas — marcar linha sã desconta pontos.</p>
            <div className="mesa__linhas">{dd.linhas.map((l) => <button key={l.id} type="button" aria-pressed={sel.includes(l.id)} className={sel.includes(l.id) ? 'on' : ''} onClick={() => setSel((s) => (s.includes(l.id) ? s.filter((x) => x !== l.id) : [...s, l.id]))}><span>{l.titulo}</span><b>{l.valor}</b></button>)}</div>
            <button type="button" className="btn-primary mesa__go" onClick={confirmarDD}>Confirmar {sel.length} marcada(s)</button>
          </div>
        )}

        {fase === 'val' && (
          <div className="mesa__corpo">
            <div className="mesa__tempo"><span>⏱ {mm(tVal)}</span><Barra p={tVal / 90} /></div>
            <p>Quanto vale o <b>patrimônio</b> (equity) da {a.nome}? Use: <b>valor da empresa = EBITDA × múltiplo</b>, e <b>patrimônio = valor da empresa − dívida líquida</b>.</p>
            <div className="mesa__grid">
              <div><small>EBITDA</small><b>{brl(a.ebitda, 0)}</b></div><div><small>DÍVIDA LÍQUIDA</small><b>{brl(a.dividaLiquida, 0)}</b></div><div><small>MÚLTIPLO DO SETOR ({a.setor})</small><b>{String(a.multiploBase).replace('.', ',')}x</b></div><div><small>SELIC</small><b>{selic.toFixed(2).replace('.', ',')}%</b></div>
            </div>
            <p className="mesa__dica">Regra de mercado: cada ponto de Selic <b>acima de 10,5%</b> reduz o múltiplo em <b>4,5%</b> (e cada ponto abaixo aumenta). Acertar em ±3% vale nota máxima.</p>
            <input className="campo__entrada mesa__input" inputMode="numeric" placeholder="Valor do patrimônio, em R$" value={oferta} onChange={(e) => setOferta(e.target.value)} aria-label="Valor do patrimônio" />
            <button type="button" className="btn-primary mesa__go" disabled={!(parseNum(oferta) > 0)} onClick={() => { resp.current.oferta = parseNum(oferta); setFase('neg'); }}>Travar o valuation</button>
          </div>
        )}

        {fase === 'neg' && (
          <div className="mesa__corpo">
            <div className="mesa__tempo"><span>⏱ {mm(tNeg)}</span><Barra p={tNeg / 120} /></div>
            <p>O vendedor pede <b>{brl(vend.pedido, 0)}</b>. Você tem <b>{RODADAS} rodadas</b>: faça ofertas e leia as contrapropostas. Ele cede com o tempo, mas <b>ofertas insultuosas encerram a conversa</b>. Quanto menor o preço fechado, maior a nota.</p>
            <div className="mesa__hist">{hist.length === 0 && <small>Faça sua primeira oferta.</small>}{hist.map((h, k) => <div key={k} style={{ borderColor: h.cor }}><span>Rodada {k + 1}: você ofereceu <b>{brl(h.o, 0)}</b></span><em style={{ color: h.cor }}>{h.txt}</em></div>)}</div>
            {!negFim.current && <><input className="campo__entrada mesa__input" inputMode="numeric" placeholder={`Oferta da rodada ${neg.length + 1} (R$)`} value={lanc} onChange={(e) => setLanc(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ofertar()} aria-label="Sua oferta" /><button type="button" className="btn-primary mesa__go" disabled={!(parseNum(lanc) > 0)} onClick={ofertar}>Ofertar ({neg.length + 1}/{RODADAS})</button></>}
          </div>
        )}

        {fase === 'fech' && (
          <div className="mesa__corpo">
            <p>Assine na janela verde: aperte <b>ASSINAR</b> (ou a tecla <kbd>Espaço</kbd>) quando o cursor estiver dentro dela. As janelas ficam menores e mais rápidas.</p>
            <div className="mesa__pista" aria-hidden="true"><i className="alvo" style={{ left: `${Math.max(0, jan[Math.min(i, 4)].alvo - jan[Math.min(i, 4)].larg) * 100}%`, width: `${Math.min(1, jan[Math.min(i, 4)].larg * 2) * 100}%` }} /><i className="cursor" style={{ left: `${pos * 100}%` }} /></div>
            <div className="mesa__bolas">{jan.map((_, k) => <span key={k} className={k < fech.length ? 'ok' : k === i ? 'on' : ''}>{k + 1}</span>)}</div>
            <div className="mesa__fb" role="status">{fb}</div>
            <button type="button" className="btn-primary mesa__go" onClick={() => assinar()} disabled={fech.length > i}>ASSINAR</button>
          </div>
        )}

        {fase === 'enviando' && <div className="mesa__corpo mesa__centro"><p>Fechando a operação…</p></div>}

        {fase === 'fim' && (
          <div className="mesa__corpo mesa__centro">
            {!res?.ok || !av ? <><p className="mesa__erro">{res?.error ?? 'Não foi possível concluir.'}</p><button type="button" className="btn-ghost" onClick={onCancel}>Fechar</button></> : (
              <>
                <div className="mesa__selo" style={{ borderColor: FAIXA[av.faixa].cor, color: FAIXA[av.faixa].cor }}>{FAIXA[av.faixa].icone}</div>
                <h3>{av.rotulo}</h3>
                <div className="mesa__liquido" style={{ color: av.liquido >= 0 ? '#4ade80' : '#f87171' }}>{av.liquido >= 0 ? '+' : '−'} {brl(Math.abs(av.liquido), 0)}</div>
                <div className="mesa__notas">{([['Due diligence', av.dd], ['Valuation', av.val], ['Negociação', av.neg], ['Fechamento', av.fech]] as const).map(([t, v]) => <div key={t}><span>{t}</span><Barra p={v} cor={v >= 0.8 ? '#22c55e' : v >= 0.5 ? '#eab308' : '#ef4444'} /><b>{(v * 100).toFixed(0)}</b></div>)}</div>
                <p className="mesa__dica">Nota final {(av.total * 100).toFixed(0)}/100{av.colapso ? ' — uma fase abaixo de 30 derrubou a operação' : ''}. Valor justo do patrimônio: <b>{brl(av.justo, 0)}</b> · múltiplo justo {String(multiploJusto(a, selic)).replace('.', ',')}x{av.preco ? <> · você fechou por <b>{brl(av.preco, 0)}</b></> : ' · sem acordo'}.</p>
                <button type="button" className="btn-primary mesa__go" onClick={onCancel}>Voltar ao trabalho</button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
