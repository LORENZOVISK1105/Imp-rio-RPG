'use client';
import { useMemo, useState } from 'react';
import { ACTION, type ActionKind, type LogEntry, type Metrics } from '@/lib/campaign';
import type { Desempenho } from '@/lib/jogo/acoes';
import { avaliarTexto } from '@/lib/jogo/avaliador';
import { AFIRMACOES, BLOCOS_TV, CONCESSOES, DOADORES, FORMATOS, MESAS, SLOGANS, TEMAS_LISTA, TONS, TV_SEGUNDOS, afirmacoesDebate, aliadoDe, crisesAbertas, desempenhoAlianca, desempenhoAtaque, desempenhoConversas, desempenhoDeTexto, desempenhoEntrevista, desempenhoJantar, desempenhoPost, desempenhoProposta, desempenhoResposta, desempenhoSantinho, desempenhoTv, eleitoresDaRua, idealTv, perguntasEntrevista, pontuarConversa, provasContra, rankTemas, temaQuente, RESPOSTAS, type BlocoTv, type OpcaoResp, type Persona, type Tom } from '@/lib/jogo/conteudo';
import type { UF } from '@/lib/states';
import { Barra, Btn, Cronometro, Passos, Ritmo, TextoLive, useContagem } from '@/components/jogo/kit';

/** AS INTERAÇÕES DA CAMPANHA — cada ação tem a sua mecânica; o que o jogador FAZ vira um Desempenho que o motor avalia (sem sorteio). */
export interface IProps { kind: ActionKind; uf?: UF; tema: string; alvo?: string; alvoNome: string; self?: Metrics; ind?: { inflacao: number; desemprego: number; pib: number }; log: LogEntry[]; uid: string; actor?: string; nth: number; atras: boolean; proximidade: number; escandalos?: { quem: string; texto: string; forca: number; at: number }[]; now: number; onDone: (d: Desempenho, extra?: { txt?: string; crise?: string }) => void }
type P = IProps;
const SELF0 = { know: 0, approval: 50, rejection: 15 };
const antes = (p: P) => p.log.filter((l) => l.uid === p.uid && l.txt).slice(-8).map((l) => l.txt!);
const Dica = ({ children }: { children: React.ReactNode }) => <p style={{ fontSize: 13, opacity: 0.8, lineHeight: 1.4 }}>{children}</p>;

/** 🎤 Comício: escreva o discurso + acerte as pausas de aplauso */
function Discurso(p: P) {
  const [txt, setTxt] = useState(''), [fase, setFase] = useState<'texto' | 'ritmo'>('texto'), ctx = useMemo(() => ({ tema: p.tema, objetivo: 'convocar' as const, min: 30, max: 140, anteriores: antes(p) }), [p.tema, p.log.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const a = avaliarTexto(txt, ctx);
  if (fase === 'texto') return (<><Dica>O estado quer ouvir sobre <b>{rankTemas(p.uf, p.ind).slice(0, 2).map((t) => t.tema).join(' e ')}</b>. Você escolheu <b>{p.tema}</b> ({Math.round(temaQuente(p.tema, p.uf, p.ind) * 100)}% do que a plateia quer). Escreva o discurso:</Dica><TextoLive valor={txt} onChange={setTxt} ctx={ctx} rows={6} placeholder="Povo de… hoje eu venho dizer que…" /><Btn primario disabled={a.palavras < 12} onClick={() => setFase('ritmo')}>Subir ao palanque →</Btn></>);
  return (<><Dica>Agora o palanque: toque nos alvos no <b>tempo das pausas</b> para arrancar os aplausos.</Dica><Ritmo beats={6} duracao={11} emoji="👏" rotulo="Aplausos da plateia" semente={p.nth + 3} onDone={(sc) => { const d = desempenhoDeTexto(a, { quente: temaQuente(p.tema, p.uf, p.ind) }); d.nota = Math.round((0.75 * d.nota + 0.25 * sc) * 100) / 100; d.resumo = [`${sc >= 0.6 ? '✔' : '✘'} Ritmo com a plateia: ${Math.round(sc * 100)}%.`, ...(d.resumo ?? [])]; p.onDone(d, { txt }); }} /></>);
}
/** 🤝 Corpo a corpo: 4 eleitores, cada um quer uma coisa diferente */
function Ruas(p: P) {
  const gente = useMemo(() => eleitoresDaRua(p.uf ?? 'BR', p.nth, p.uid), [p.uf, p.nth, p.uid]), [i, setI] = useState(0), [esc, setEsc] = useState<{ p: Persona; o: OpcaoResp }[]>([]), [ult, setUlt] = useState<{ o: OpcaoResp; s: number } | null>(null), pe = gente[i];
  if (!pe) return null; const ops = RESPOSTAS(pe);
  const escolher = (o: OpcaoResp) => { if (ult) return; const s = pontuarConversa(pe, o); setUlt({ o, s }); setTimeout(() => { const n = [...esc, { p: pe, o }]; setUlt(null); if (i + 1 >= gente.length) p.onDone(desempenhoConversas(n)); else { setEsc(n); setI(i + 1); } }, 1300); };
  return (<><Passos n={gente.length} atual={i} /><div className="jg-card"><div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><span style={{ fontSize: 40 }}>{pe.emoji}</span><div><b>{pe.nome}, {pe.idade}</b><div style={{ fontSize: 12, opacity: 0.7 }}>{pe.perfil}</div></div></div><p style={{ fontStyle: 'italic', lineHeight: 1.4 }}>“{pe.fala}”</p></div>
    <div style={{ display: 'grid', gap: 8 }}>{ops.map((o) => <button key={o.id} className="jg-opt" aria-pressed={ult?.o.id === o.id} disabled={!!ult} onClick={() => escolher(o)}>{o.texto}</button>)}</div>
    {ult && <div style={{ textAlign: 'center', fontWeight: 800, color: ult.s >= 0.6 ? '#4ade80' : '#f87171', animation: 'jg-pop .3s both' }}>{ult.s >= 0.6 ? `${pe.emoji} ${pe.nome} gostou!` : `${pe.emoji} ${pe.nome} não se convenceu…`}</div>}</>);
}
/** 📰 Santinho: escolha o slogan e 3 pilares */
function Santinho(p: P) {
  const [sl, setSl] = useState('s1'), [pil, setPil] = useState<string[]>([]), tg = (t: string) => setPil((x) => (x.includes(t) ? x.filter((y) => y !== t) : x.length >= 3 ? x : [...x, t]));
  return (<><Dica>Escolha <b>3 pilares</b> e o slogan. O que o eleitor de {p.uf ?? 'todo o país'} mais quer agora muda com a economia.</Dica>
    <div className="jg-card"><b style={{ fontSize: 13 }}>Pilares ({pil.length}/3)</b><div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{TEMAS_LISTA.map((t) => <button key={t} className="jg-chip" aria-pressed={pil.includes(t)} onClick={() => tg(t)}>{t}</button>)}</div></div>
    <div className="jg-card"><b style={{ fontSize: 13 }}>Slogan</b>{SLOGANS.map((s) => <button key={s.id} className="jg-opt" aria-pressed={sl === s.id} onClick={() => setSl(s.id)}>“{s.texto}”</button>)}</div>
    <Btn primario disabled={pil.length < 1} onClick={() => p.onDone(desempenhoSantinho(sl, pil, p.uf, p.ind))}>Mandar imprimir</Btn></>);
}
/** 📱 Post: texto curto + formato */
function Post(p: P) {
  const [txt, setTxt] = useState(''), [fmt, setFmt] = useState('texto'), ctx = useMemo(() => ({ tema: p.tema, objetivo: 'convocar' as const, min: 10, max: 55, anteriores: antes(p) }), [p.tema, p.log.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return (<><Dica>Tema: <b>{p.tema}</b>. Posts curtos, claros e humanos funcionam; repetir o mesmo texto não.</Dica><TextoLive valor={txt} onChange={setTxt} ctx={ctx} rows={3} maxChars={280} compacto /><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{FORMATOS.map((f) => <button key={f.id} className="jg-chip" aria-pressed={fmt === f.id} onClick={() => setFmt(f.id)}>{f.rotulo}</button>)}</div><Btn primario disabled={txt.trim().length < 8} onClick={() => p.onDone(desempenhoPost(avaliarTexto(txt, ctx), fmt), { txt })}>Publicar</Btn></>);
}
/** 🎙️ Entrevista: 3 perguntas, 60 s cada, tom + resposta */
function Entrevista(p: P) {
  const qs = useMemo(() => perguntasEntrevista(`${p.uid}|${p.nth}`), [p.uid, p.nth]), [i, setI] = useState(0), [rs, setRs] = useState<{ q: (typeof qs)[number]; texto: string; tom: Tom }[]>([]), [txt, setTxt] = useState(''), [tom, setTom] = useState<Tom>('calmo'), q = qs[i];
  const ctx = useMemo(() => ({ tema: q.tema, objetivo: q.armadilha === 'hostil' ? ('defender' as const) : ('explicar' as const), min: 14, max: 90, anteriores: antes(p) }), [q, p.log.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const avancar = (texto: string) => { const n = [...rs, { q, texto, tom }]; if (i + 1 >= qs.length) p.onDone(desempenhoEntrevista(n, antes(p)), { txt: n.map((x) => x.texto).join(' ').slice(0, 280) }); else { setRs(n); setI(i + 1); setTxt(''); setTom('calmo'); } };
  const rest = useContagem(60, true, () => avancar(txt)); // eslint-disable-line react-hooks/exhaustive-deps
  return (<div key={i} style={{ display: 'grid', gap: 10 }}><Passos n={qs.length} atual={i} /><div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Cronometro total={60} restante={rest} tam={78} /><div className="jg-card" style={{ flex: 1 }}><small style={{ opacity: 0.7 }}>🎙️ Repórter · {q.tema}</small><b style={{ lineHeight: 1.35 }}>{q.texto}</b></div></div>
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{TONS.map((t) => <button key={t.id} className="jg-chip" aria-pressed={tom === t.id} onClick={() => setTom(t.id)}>{t.rotulo}</button>)}</div><TextoLive valor={txt} onChange={setTxt} ctx={ctx} rows={4} compacto /><Btn primario disabled={txt.trim().length < 6} onClick={() => avancar(txt)}>{i + 1 >= qs.length ? 'Encerrar entrevista' : 'Próxima pergunta →'}</Btn></div>);
}
/** 📺 Programa de TV: distribua 60 segundos */
function Tv(p: P) {
  const self = p.self ?? SELF0, ideal = useMemo(() => idealTv(self, p.atras), [self.know, self.approval, self.rejection, p.atras]); // eslint-disable-line react-hooks/exhaustive-deps
  const [al, setAl] = useState<Record<BlocoTv, number>>({ proposta: 12, depoimento: 12, jingle: 12, bio: 12, ataque: 12 }), tot = Object.values(al).reduce((a, b) => a + b, 0), mv = (b: BlocoTv, d: number) => setAl((x) => ({ ...x, [b]: Math.max(0, Math.min(TV_SEGUNDOS, x[b] + d)) }));
  const dicas = [self.know < 35 && 'Você ainda é pouco conhecido.', self.rejection > 30 && 'Sua rejeição está alta.', p.atras && 'Você está atrás do líder.', self.approval > 65 && 'Sua aprovação é boa.'].filter(Boolean);
  return (<><Dica>Monte os <b>{TV_SEGUNDOS} segundos</b> do seu programa. {dicas.length ? <>Seu momento: {dicas.join(' ')}</> : 'Equilibre os blocos.'}</Dica>
    <div style={{ display: 'grid', gap: 8 }}>{BLOCOS_TV.map((b) => <div key={b.id} className="jg-card" style={{ gridTemplateColumns: '1fr auto', alignItems: 'center' }}><div><b>{b.rotulo}</b><div style={{ fontSize: 12, opacity: 0.7 }}>{b.desc}</div><div style={{ height: 6, borderRadius: 4, background: 'rgba(255,255,255,.1)', marginTop: 6 }}><div style={{ height: '100%', width: `${(al[b.id] / TV_SEGUNDOS) * 100}%`, background: '#3b82f6', borderRadius: 4, transition: 'width .2s' }} /></div></div><div style={{ display: 'flex', gap: 6, alignItems: 'center' }}><Btn onClick={() => mv(b.id, -3)} style={{ minWidth: 40 }}>−</Btn><b className="mono" style={{ minWidth: 34, textAlign: 'center' }}>{al[b.id]}s</b><Btn onClick={() => mv(b.id, 3)} style={{ minWidth: 40 }}>+</Btn></div></div>)}</div>
    <div style={{ textAlign: 'center', fontWeight: 800, color: tot === TV_SEGUNDOS ? '#4ade80' : '#facc15' }}>{tot}/{TV_SEGUNDOS}s {tot === TV_SEGUNDOS ? '✔' : tot > TV_SEGUNDOS ? '(passou do tempo)' : '(sobra tempo)'}</div><span hidden>{JSON.stringify(ideal)}</span>
    <Btn primario disabled={tot > TV_SEGUNDOS || tot < 30} onClick={() => p.onDone(desempenhoTv(al, self, p.atras))}>Colocar no ar</Btn></>);
}
/** 💬 Debate-treino: 3 afirmações do rival, 45 s cada */
function DebateTreino(p: P) {
  const af = useMemo(() => afirmacoesDebate(`${p.uid}|${p.nth}`), [p.uid, p.nth]), [i, setI] = useState(0), [ds, setDs] = useState<Desempenho[]>([]), [txt, setTxt] = useState(''), a = af[i];
  const ctx = useMemo(() => ({ tema: a.tema, objetivo: 'defender' as const, min: 14, max: 80, anteriores: antes(p) }), [a, p.log.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const avancar = (t: string) => { const d = desempenhoDeTexto(avaliarTexto(t, ctx)); const n = [...ds, d]; if (i + 1 >= af.length) { const m = (k: 'nota' | 'risco' | 'hostilidade' | 'originalidade' | 'concretude' | 'empatia') => n.reduce((s, x) => s + x[k], 0) / n.length; p.onDone({ nota: m('nota'), risco: m('risco'), hostilidade: m('hostilidade'), originalidade: m('originalidade'), concretude: m('concretude'), empatia: m('empatia'), quente: 0.6, resumo: n.flatMap((x) => x.resumo ?? []).slice(0, 6) }, { txt: t.slice(0, 280) }); } else { setDs(n); setI(i + 1); setTxt(''); } };
  const rest = useContagem(45, true, () => avancar(txt)); // eslint-disable-line react-hooks/exhaustive-deps
  return (<div key={i} style={{ display: 'grid', gap: 10 }}><Passos n={af.length} atual={i} /><div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Cronometro total={45} restante={rest} tam={78} /><div className="jg-card" style={{ flex: 1 }}><small style={{ opacity: 0.7 }}>⚔️ O rival diz · {a.tema}</small><b style={{ lineHeight: 1.35 }}>“{a.texto}”</b></div></div><Dica>Rebata com dados e foco — sem ofender.</Dica><TextoLive valor={txt} onChange={setTxt} ctx={ctx} rows={4} compacto /><Btn primario disabled={txt.trim().length < 6} onClick={() => avancar(txt)}>{i + 1 >= af.length ? 'Encerrar debate' : 'Próximo round →'}</Btn></div>);
}
/** 🔥 Ataque / 🚩 denúncia: escolha as provas e escreva */
function Ataque(p: P) {
  const provas = useMemo(() => provasContra(p.alvo ?? '', p.log, p.now, p.escandalos), [p.alvo, p.log, p.now, p.escandalos]), [sel, setSel] = useState<string[]>([]), [txt, setTxt] = useState(''), tipo = p.kind === 'denunciar' ? 'denunciar' : 'ataque';
  const ctx = useMemo(() => ({ tema: p.tema, objetivo: 'atacar' as const, exige: [p.alvoNome], min: tipo === 'ataque' ? 18 : 8, max: 120, anteriores: antes(p) }), [p.tema, p.alvoNome, p.log.length, tipo]); // eslint-disable-line react-hooks/exhaustive-deps
  const tg = (id: string) => setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : x.length >= 2 ? x : [...x, id]));
  return (<><Dica>Contra <b>{p.alvoNome}</b> ({p.tema}). Anexe até 2 <b>provas</b>: o que ele já fez de errado na campanha vira munição; boato quase não pesa.</Dica>
    <div style={{ display: 'grid', gap: 6 }}>{provas.map((pr) => <button key={pr.id} className="jg-opt" aria-pressed={sel.includes(pr.id)} onClick={() => tg(pr.id)}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>{pr.fonte === 'boato' ? '💬' : pr.fonte === 'imprensa' ? '📰' : '📂'} {pr.titulo}</span><small className="mono">{pr.fonte}</small></div><Barra rotulo="Força" v={pr.forca} /></button>)}</div>
    <TextoLive valor={txt} onChange={setTxt} ctx={ctx} rows={4} compacto placeholder={`Cite ${p.alvoNome} e as provas…`} /><Btn primario disabled={txt.trim().length < 8} onClick={() => p.onDone(desempenhoAtaque(txt, provas.filter((x) => sel.includes(x.id)), p.alvoNome, p.tema, tipo, antes(p)), { txt })}>{tipo === 'ataque' ? 'Lançar o ataque' : 'Publicar a denúncia'}</Btn></>);
}
/** 🛡️ Nota de esclarecimento: responda a UMA crise aberta */
function Resposta(p: P) {
  const crises = useMemo(() => crisesAbertas(p.actor ?? '', p.log, p.now), [p.actor, p.log, p.now]), [cid, setCid] = useState(crises[0]?.id ?? ''), [txt, setTxt] = useState(''), c = crises.find((x) => x.id === cid);
  const ctx = useMemo(() => ({ objetivo: 'defender' as const, min: 20, max: 110, exige: c ? [c.titulo.split(' ').find((w) => w.length > 4) ?? ''] : [], anteriores: antes(p) }), [c, p.log.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return (<>{crises.length ? <><Dica>Escolha a crise a responder. Quanto maior o estrago, mais há a recuperar — e uma nota ruim piora tudo.</Dica><div style={{ display: 'grid', gap: 6 }}>{crises.map((x) => <button key={x.id} className="jg-opt" aria-pressed={cid === x.id} onClick={() => setCid(x.id)}>⚠️ {x.titulo} <small className="mono" style={{ opacity: 0.7 }}>· estrago {x.pontos.toFixed(1)}</small></button>)}</div></> : <Dica>Não há crise aberta agora. Uma nota preventiva rende pouco.</Dica>}
    <TextoLive valor={txt} onChange={setTxt} ctx={ctx} rows={4} compacto placeholder="Nota à imprensa: esclarecemos que…" /><Btn primario disabled={txt.trim().length < 10} onClick={() => p.onDone(desempenhoResposta(avaliarTexto(txt, ctx), c), { txt, crise: c?.id })}>Publicar nota</Btn></>);
}
/** 🧾 Proposta: texto + custo estimado */
function Proposta(p: P) {
  const [txt, setTxt] = useState(''), [custo, setCusto] = useState(6), ctx = useMemo(() => ({ tema: p.tema, objetivo: 'propor' as const, min: 25, max: 130, anteriores: antes(p) }), [p.tema, p.log.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return (<><Dica>Proposta para <b>{p.tema}</b>. Diga <b>quanto</b>, <b>para quando</b> e <b>de onde sai o dinheiro</b>.</Dica><TextoLive valor={txt} onChange={setTxt} ctx={ctx} rows={5} placeholder="Vou criar…" /><div className="jg-card"><label style={{ fontSize: 13 }}>Custo estimado: <b className="mono">R$ {custo} bi</b></label><input type="range" min={1} max={60} value={custo} onChange={(e) => setCusto(Number(e.target.value))} aria-label="Custo estimado em bilhões" /></div><Btn primario disabled={txt.trim().length < 15} onClick={() => p.onDone(desempenhoProposta(avaliarTexto(txt, ctx), txt, custo, p.ind), { txt })}>Divulgar proposta</Btn></>);
}
/** 🍽️ Jantar: monte a mesa (5 lugares) */
function Jantar(p: P) {
  const [ids, setIds] = useState<string[]>([]), tg = (id: string) => setIds((x) => (x.includes(id) ? x.filter((y) => y !== id) : x.length >= MESAS ? x : [...x, id])), d = desempenhoJantar(ids);
  return (<><Dica>Escolha até <b>{MESAS} convidados</b>. Quem dá mais dinheiro nem sempre dá menos problema.</Dica><div style={{ display: 'grid', gap: 6, gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))' }}>{DOADORES.map((x) => <button key={x.id} className="jg-opt" aria-pressed={ids.includes(x.id)} onClick={() => tg(x.id)}><b>{x.emoji} {x.nome}</b><div style={{ fontSize: 12, opacity: 0.75 }}>{x.perfil} · doa ~{x.doacao} de verba</div><div style={{ fontSize: 12, color: x.duvidoso ? '#fca5a5' : '#86efac' }}>{x.nota}</div></button>)}</div><div style={{ textAlign: 'center', fontWeight: 800 }}>Mesa: {ids.length}/{MESAS} · arrecadação prevista {d.arrecadado ?? 0}</div><Btn primario disabled={!ids.length} onClick={() => p.onDone(d)}>Servir o jantar</Btn></>);
}
/** 🏛️ Aliança: duas concessões para um aliado com perfil próprio */
function Alianca(p: P) {
  const al = useMemo(() => aliadoDe(p.uf ?? 'BR'), [p.uf]), [ids, setIds] = useState<string[]>([]), tg = (id: string) => setIds((x) => (x.includes(id) ? x.filter((y) => y !== id) : x.length >= 2 ? x : [...x, id]));
  return (<><Dica>Em {p.uf}: <b>{al.nome}</b>. Seu perfil é <b>{al.perfil}</b>: {al.perfil === 'poder' ? 'quer espaço e cargos' : al.perfil === 'local' ? 'quer obras e verba para a região' : al.perfil === 'ideologico' ? 'quer ver a pauta dele no seu programa' : 'quer vantagem prática'}. Escolha até 2 concessões:</Dica><div style={{ display: 'grid', gap: 6 }}>{CONCESSOES.map((c) => <button key={c.id} className="jg-opt" aria-pressed={ids.includes(c.id)} onClick={() => tg(c.id)}>{c.texto}</button>)}</div><Btn primario disabled={!ids.length} onClick={() => p.onDone(desempenhoAlianca(p.uf ?? 'BR', ids, p.proximidade))}>Fechar o acordo</Btn></>);
}
/** 🔎 Pesquisa interna: sem minigame, só custa */
function Interna(p: P) { const s = p.self ?? SELF0; return (<><Dica>Sua pesquisa interna vai mostrar o retrato atual e ajuda a afinar o discurso.</Dica><Barra rotulo="Conhecimento" v={s.know / 100} /><Barra rotulo="Aprovação" v={s.approval / 100} /><Barra rotulo="Rejeição" v={s.rejection / 100} inv /><Btn primario onClick={() => p.onDone({ nota: 0.6, risco: 0, hostilidade: 0, originalidade: 1, concretude: 0.6, empatia: 0.5 })}>Encomendar pesquisa</Btn></>); }
/** 📣 Divulgar candidato: um pedido de voto, curto e sincero */
function Apoiar(p: P) {
  const [txt, setTxt] = useState(''), ctx = useMemo(() => ({ objetivo: 'convocar' as const, min: 8, max: 50, exige: [], anteriores: antes(p) }), [p.log.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return (<><Dica>Peça voto para <b>{p.alvoNome}</b> com as suas palavras: curto, sincero, sem ofender ninguém.</Dica><TextoLive valor={txt} onChange={setTxt} ctx={ctx} rows={3} compacto /><Btn primario disabled={txt.trim().length < 8} onClick={() => p.onDone(desempenhoDeTexto(avaliarTexto(txt, ctx)), { txt })}>Publicar</Btn></>);
}
/** ✊ Militância de rua: ritmo */
function Rua(p: P) { return (<><Dica>Bandeiraço por <b>{p.alvoNome}</b> em {p.uf}: toque nos alvos no ritmo da batucada.</Dica><Ritmo beats={8} duracao={13} emoji="🚩" rotulo="Bandeiraço" semente={p.nth + 11} onDone={(sc) => p.onDone({ nota: Math.round(sc * 100) / 100, risco: 0.05, hostilidade: 0, originalidade: 1, concretude: 0.4, empatia: 0.6, quente: 0.6, resumo: [`${sc >= 0.6 ? '✔' : '✘'} Sincronia da militância: ${Math.round(sc * 100)}%.`] })} /></>); }

export function Interacao(p: P) {
  switch (p.kind) {
    case 'comicio': return <Discurso {...p} />; case 'corpo': return <Ruas {...p} />; case 'panfleto': return <Santinho {...p} />; case 'post': return <Post {...p} />; case 'entrevista': return <Entrevista {...p} />;
    case 'tv': return <Tv {...p} />; case 'debate': return <DebateTreino {...p} />; case 'ataque': case 'denunciar': return <Ataque {...p} />; case 'resposta': return <Resposta {...p} />; case 'plano': return <Proposta {...p} />;
    case 'jantar': return <Jantar {...p} />; case 'alianca': return <Alianca {...p} />; case 'pesquisa': return <Interna {...p} />; case 'apoiar': return <Apoiar {...p} />; case 'rua': return <Rua {...p} />;
  }
  void ACTION; void AFIRMACOES; return null;
}
