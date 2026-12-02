'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { claim, pushAction } from '@/lib/actions';
import { eventoDebate } from '@/lib/jogo/eventos';
import { anunciar } from '@/lib/useAutoDiscord';
import { useAuth } from '@/lib/auth';
import { ELECTION_ID } from '@/lib/firebase';
import { resolver } from '@/lib/jogo/acoes';
import { useProfile } from '@/lib/profile';
import { useApuracao } from '@/lib/store';
import { AVATAR_PADRAO } from '@/lib/debate/avatar';
import { desempenhoDoDebate, podeAvancar, relogio, resultado, type Placar } from '@/lib/debate/core';
import { REACOES, apagarDebate, avancarEtapa, encerrarDebate, enviarFala, entrarPlateia, iniciarDebate, legendaAoVivo, pausarDebate, reagir, retomarDebate, sairPulpito, salvarAvatar, salvarResultado, tomarPulpito, useLegenda, useSala, useServerOffset, votar } from '@/lib/debate/data';
import { Transcritor, sttSuportado } from '@/lib/debate/stt';
import { Voz, voiceSupported } from '@/lib/debate/voice';
import { JOGO_CSS, Barra, Btn, Cronometro } from '@/components/jogo/kit';
import { AvatarEditor } from './AvatarEditor';
import { DebateScene, type CameraModo } from './scene';

const CSS = `${JOGO_CSS}
.deb{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}@media(min-width:1050px){.deb{grid-template-columns:minmax(0,1fr) 340px;align-items:start}}
.deb-stage{position:relative;width:100%;aspect-ratio:16/9;min-height:240px;border-radius:16px;overflow:hidden;background:#05070d;border:1px solid #2c3441}@media(max-width:700px){.deb-stage{aspect-ratio:4/3.4}}
.deb-stage canvas{width:100%;height:100%;display:block;touch-action:none}.deb-hud{position:absolute;left:8px;right:8px;display:flex;gap:6px;flex-wrap:wrap;pointer-events:none}.deb-hud>*{pointer-events:auto}
.deb-badge{background:rgba(2,6,15,.75);color:#fff;border-radius:999px;padding:5px 11px;font-size:12px;backdrop-filter:blur(4px)}
.deb-side{display:grid;gap:10px}.deb-slot{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;padding:8px 10px;border:1px solid #2c3441;border-radius:12px;background:#12161c}
.deb-live{outline:2px solid #22c55e;box-shadow:0 0 18px rgba(34,197,94,.35)}`;
const NOMES: Record<string, string> = { abertura: 'Abertura', pergunta: 'Pergunta', replica: 'Réplica', treplica: 'Tréplica', encerramento: 'Encerramento' };

/** SALA DE DEBATE — palco 3D, microfone, cronômetro, plateia, votação, resultado e efeito na campanha. */
export function SalaDebate({ did, onSair }: { did: string; onSair: () => void }) {
  const { user, role } = useAuth(), profile = useProfile(user?.uid), { cmap } = useApuracao(), sala = useSala(ELECTION_ID, did), off = useServerOffset(), legendas = useLegenda(ELECTION_ID, did), admin = role === 'admin', uid = user?.uid ?? '', nome = profile?.name || user?.displayName || 'Jogador';
  const [tick, setTick] = useState(0); useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 250); return () => clearInterval(t); }, []);
  const agora = Date.now() + off, cfg = sala.cfg, st = sala.estado, rt = sala.roteiro; void tick;
  const meSlot = sala.slots.find((s) => s.uid === uid)?.n ?? null, noPublico = sala.plateia.some((p) => p.uid === uid), relog = st ? relogio(rt, st, agora) : null, etapa = relog?.etapa, fase = st?.fase ?? 'lobby', acabou = fase === 'fim' || (!!st && fase !== 'lobby' && st.idx >= rt.length && rt.length > 0);
  const falanteSlot = fase === 'andando' && etapa ? etapa.slot : null, falante = sala.slots.find((s) => s.n === falanteSlot), minhaVez = fase === 'andando' && !!etapa && meSlot !== null && etapa.slot === meSlot && !acabou;
  // ── 3D
  const cv = useRef<HTMLCanvasElement>(null), cena = useRef<DebateScene | null>(null), [semGL, setSemGL] = useState(false), [camera, setCamera] = useState<CameraModo>('auto'), vistas = useRef(new Set<string>()), primeiraReacao = useRef(true);
  useEffect(() => { if (!cv.current) return; try { cena.current = new DebateScene(cv.current); } catch { setSemGL(true); } return () => { cena.current?.dispose(); cena.current = null; }; }, []);
  const chavePessoas = JSON.stringify([sala.slots.map((s) => [s.n, s.uid, s.name, s.av]), cfg?.maxParticipantes, cfg?.modelo]), chavePlateia = JSON.stringify(sala.plateia.map((p) => [p.uid, p.av]));
  useEffect(() => { const c = cena.current; if (!c || !cfg) return; c.setModelo(cfg.modelo); c.setPulpitos(sala.slots.map((s) => ({ id: s.uid, nome: s.name, av: s.av ?? AVATAR_PADRAO, slot: s.n })), cfg.maxParticipantes); }, [chavePessoas]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { cena.current?.setPlateia([...sala.plateia.map((p) => ({ id: p.uid, nome: p.name, av: p.av })), ...sala.slots.filter(() => false).map((s) => ({ id: s.uid, nome: s.name }))]); }, [chavePlateia]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { cena.current?.setCamera(camera); }, [camera]);
  useEffect(() => { for (const r of sala.reacoes) { if (vistas.current.has(r.id)) continue; vistas.current.add(r.id); if (!primeiraReacao.current) cena.current?.reagir(r.e, false); } primeiraReacao.current = false; }, [sala.reacoes]);
  // ── voz, fala e legendas
  const voz = useRef<Voz | null>(null), audio = useRef<HTMLAudioElement>(null), stt = useRef<Transcritor | null>(null), [nivel, setNivel] = useState(0), [nivelOuv, setNivelOuv] = useState(0), [mudo, setMudo] = useState(false), [vozOk, setVozOk] = useState<null | boolean>(null), [digitado, setDigitado] = useState(''), digRef = useRef(''), [legendaMinha, setLegendaMinha] = useState(''), [som, setSom] = useState(true), [erro, setErro] = useState('');
  digRef.current = digitado; useEffect(() => { if (uid && !voz.current) voz.current = new Voz(ELECTION_ID, did, uid); return () => { void voz.current?.parar(); }; }, [uid, did]);
  const txtMinha = useRef(''), t0Fala = useRef(0), ultLegenda = useRef(0);
  useEffect(() => { // MINHA VEZ: abre o microfone, transcreve, legenda ao vivo; ao acabar, registra a fala
    if (!minhaVez || !etapa) return; const idx = etapa.idx, slot = etapa.slot, seg = etapa.seg; t0Fala.current = Date.now(); txtMinha.current = ''; setDigitado(''); setLegendaMinha(''); setErro('');
    void (async () => { const ok = await voz.current?.falar(setNivel, false); setVozOk(!!ok); if (!ok && voiceSupported()) setErro('Não consegui abrir o microfone: confira a permissão do navegador. Você pode falar por texto abaixo.'); })();
    const tr = new Transcritor((f, p) => { txtMinha.current = f; const l = `${f} ${p}`.trim(); setLegendaMinha(l); if (Date.now() - ultLegenda.current > 1100) { ultLegenda.current = Date.now(); void legendaAoVivo(ELECTION_ID, did, slot, l).catch(() => undefined); } }, (e) => setErro(e)); stt.current = tr; tr.iniciar();
    return () => { const falado = tr.parar(), texto = (falado || txtMinha.current || digRef.current).trim(), usado = Math.min(seg, (Date.now() - t0Fala.current) / 1000); stt.current = null; void voz.current?.parar(); setNivel(0); void legendaAoVivo(ELECTION_ID, did, slot, '').catch(() => undefined); void enviarFala(ELECTION_ID, did, { idx, slot, uid, texto: [falado || txtMinha.current, digRef.current].filter(Boolean).join(' ').trim() || texto, seg, usado }).catch(() => undefined); };
  }, [minhaVez, etapa?.idx]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { voz.current?.setMudo(mudo || fase === 'pausado'); }, [mudo, fase]);
  useEffect(() => { // OUVINTE
    const v = voz.current; if (!v || !audio.current) return; if (falante && falante.uid !== uid && fase === 'andando') void v.ouvir(falante.uid, audio.current, setNivelOuv); else if (!minhaVez) void v.pararOuvir();
  }, [falante?.uid, fase, minhaVez, uid]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (audio.current) audio.current.muted = !som; }, [som]);
  // ── relógio: avança quando vence
  const avancando = useRef(-1);
  useEffect(() => {
    if (!st || fase !== 'andando' || !relog || !etapa || avancando.current === st.idx) return; const venceuHa = (agora - (st.inicio + etapa.seg * 1000)); if (!podeAvancar(admin, meSlot !== null, relog.restante, venceuHa) || relog.restante > 0) return;
    avancando.current = st.idx; void avancarEtapa(ELECTION_ID, did, st.idx, { fase: 'andando', idx: st.idx + 1 }).catch(() => { avancando.current = -1; });
  }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps
  // ── tela do palco
  const ligenda = falante ? (falante.uid === uid ? legendaMinha : legendas[String(falante.n)]?.t) : '';
  useEffect(() => { const c = cena.current; if (!c) return; c.setFalando(falanteSlot, falante?.uid === uid ? nivel : nivelOuv || (fase === 'andando' ? 0.35 + 0.25 * Math.abs(Math.sin(Date.now() / 160)) : 0)); c.setTela({ titulo: cfg?.titulo ?? 'Debate', etapa: etapa ? `${NOMES[etapa.tipo]}${etapa.rodada !== undefined ? ` · rodada ${etapa.rodada + 1}` : ''}` : '', falante: falante?.name ?? '', pergunta: etapa?.pergunta?.texto ?? (fase === 'lobby' ? `${sala.slots.length} candidato(s) no palco · ${sala.plateia.length} na plateia` : acabou ? 'Veja o resultado ao lado.' : ''), restante: relog?.restante ?? 0, total: etapa?.seg ?? 1, fase: acabou ? 'fim' : fase, legenda: ligenda || undefined }); }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps
  // ── presença na plateia
  useEffect(() => { if (!uid || meSlot !== null) return; return entrarPlateia(ELECTION_ID, did, uid, nome); }, [uid, did, meSlot === null]); // eslint-disable-line react-hooks/exhaustive-deps
  // ── resultado
  const placar: Placar[] = useMemo(() => (acabou && rt.length ? resultado(rt, sala.falas, sala.votos, (st?.sl ? st.sl.split(',').map(Number) : sala.slots.map((s) => s.n)).map((n) => ({ slot: n, uid: sala.slots.find((s) => s.n === n)?.uid ?? '' }))) : []), [acabou, rt, sala.falas, sala.votos, sala.slots, st?.sl]);
  const feito = useRef(''), [registrado, setRegistrado] = useState('');
  useEffect(() => { if (!acabou || !placar.length || !admin || sala.resultado || feito.current === 'r') return; feito.current = 'r'; void salvarResultado(ELECTION_ID, did, placar.map((p) => ({ slot: p.slot, uid: p.uid, total: p.total, motor: p.motor, plateia: p.plateia }))).catch(() => undefined); void claim(ELECTION_ID, `disc-deb-${did}`).then((m) => (m ? anunciar(eventoDebate(did, cfg?.titulo ?? 'Debate', placar.map((p) => ({ nome: sala.slots.find((x) => x.n === p.slot)?.name ?? `Púlpito ${p.slot + 1}`, total: p.total })))) : undefined)).catch(() => undefined); }, [acabou, placar, admin, sala.resultado, did]);
  useEffect(() => { // o desempenho no debate vira ação de campanha do candidato (uma vez)
    if (!acabou || !placar.length || feito.current === 'c' || meSlot === null) return; const meu = placar.findIndex((p) => p.uid === uid), cand = Object.values(cmap).find((c) => c.uid === uid); if (meu < 0 || !cand) return; feito.current = 'c';
    const o = resolver({ actor: cand.id, kind: 'debate', recentes: 0, nameOf: (id) => cmap[id]?.name ?? id, d: desempenhoDoDebate(placar[meu], meu, placar.length), custoVerba: 0 });
    void pushAction(ELECTION_ID, { id: `debate-${did}-${uid.slice(0, 6)}`, uid, at: Date.now(), kind: 'debate', actor: cand.id, out: o }).then(() => setRegistrado(`${o.title}: seu desempenho no debate já conta na campanha.`)).catch(() => undefined);
  }, [acabou, placar, meSlot, uid, cmap, did]);
  // ── ações
  const [editor, setEditor] = useState(false), [msg, setMsg] = useState(''), ult = useRef(0);
  const tomar = async (n?: number) => { try { const r = await tomarPulpito(ELECTION_ID, did, uid, nome, n); if (r === null) setMsg('Todos os púlpitos estão ocupados.'); } catch { setMsg('Não foi possível ocupar o púlpito.'); } };
  const reagirA = (e: string) => { if (Date.now() - ult.current < 1400) return; ult.current = Date.now(); void reagir(ELECTION_ID, did, uid, e).catch(() => undefined); cena.current?.reagir(e); };
  const rodadaAtual = etapa?.rodada ?? (st ? (rt.filter((e) => e.rodada !== undefined && e.idx <= st.idx).pop()?.rodada ?? null) : null), meuVoto = rodadaAtual !== null ? sala.votos[rodadaAtual]?.[uid] : undefined, votando = fase !== 'lobby' && rodadaAtual !== null && meSlot === null && !acabou;
  const iniciar = useCallback(() => { if (sala.slots.length < 2) return setMsg('Precisa de pelo menos 2 candidatos nos púlpitos.'); void iniciarDebate(ELECTION_ID, did, sala.slots.map((s) => s.n)); }, [sala.slots, did]);
  if (!cfg) return <p style={{ padding: 20 }}>Carregando o debate…</p>;
  const mm = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  return (
    <div className="deb"><style>{CSS}</style>
      <div style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <div className="deb-stage">
          <canvas ref={cv} aria-label="Palco do debate em 3D" />
          {semGL && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: 20, textAlign: 'center', background: '#0b1020' }}><div><b>Seu aparelho não conseguiu abrir o palco 3D.</b><p style={{ opacity: 0.8, marginTop: 6 }}>O debate continua normalmente: veja o cronômetro, a pergunta e as falas ao lado e abaixo.</p>{etapa && <p style={{ fontSize: 22, marginTop: 8 }}>🎙️ {falante?.name} · {mm(relog?.restante ?? 0)}</p>}</div></div>}
          <div className="deb-hud" style={{ top: 8 }}><span className="deb-badge">{cfg.modelo === 'eua' ? '🇺🇸 Formato americano' : '🇧🇷 Formato brasileiro'}</span><span className="deb-badge">{acabou ? '🏁 Encerrado' : fase === 'andando' ? '🔴 Ao vivo' : fase === 'pausado' ? '⏸️ Pausado' : '⏳ Aguardando'}</span><span className="deb-badge">👥 {sala.slots.length + sala.plateia.length}</span><span style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>{(['auto', 'palco', 'plateia'] as CameraModo[]).map((c) => <button key={c} className="deb-badge" aria-pressed={camera === c} onClick={() => setCamera(c)} style={{ border: camera === c ? '1px solid #60a5fa' : '1px solid transparent', cursor: 'pointer' }}>🎥 {c === 'auto' ? 'Auto' : c === 'palco' ? 'Palco' : 'Plateia'}</button>)}</span></div>
          {ligenda && <div className="deb-hud" style={{ bottom: 8 }}><span className="deb-badge" style={{ fontSize: 14, maxWidth: '100%' }} aria-live="polite">💬 {ligenda.slice(-160)}</span></div>}
        </div>
        <audio ref={audio} autoPlay playsInline />
        {/* barra de status e controles */}
        <div className="jg-card" style={{ gridTemplateColumns: 'auto 1fr', alignItems: 'center' }}>
          {etapa && fase !== 'lobby' && !acabou ? <Cronometro total={etapa.seg} restante={relog?.restante ?? 0} tam={78} rotulo={NOMES[etapa.tipo]} /> : <span style={{ fontSize: 40 }}>🎙️</span>}
          <div style={{ minWidth: 0 }}>
            {acabou ? <b>Debate encerrado. Resultado ao lado.</b> : fase === 'lobby' ? <><b>Sala aberta</b><div style={{ fontSize: 13, opacity: 0.8 }}>Ocupe um púlpito para debater ou fique na plateia. O admin inicia quando houver 2 ou mais candidatos.</div></> : <><b>{falante ? `${falante.name} está com a palavra` : '…'}</b>{etapa?.pergunta && <div style={{ fontSize: 14, opacity: 0.9, lineHeight: 1.35 }}>“{etapa.pergunta.texto}”</div>}{etapa?.contra !== undefined && <div style={{ fontSize: 12, opacity: 0.7 }}>{etapa.tipo === 'replica' ? 'Réplica a ' : 'Tréplica a '}{sala.slots.find((s) => s.n === etapa.contra)?.name}</div>}</>}
          </div>
        </div>
        {minhaVez && (
          <div className="jg-card" style={{ borderColor: '#22c55e' }}>
            <b>🎤 É a sua vez! Fale agora.</b>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><div style={{ flex: 1, minWidth: 140 }}><Barra rotulo={vozOk === false ? 'Sem microfone (use o texto)' : 'Seu microfone'} v={nivel} /></div><Btn onClick={() => setMudo((m) => !m)}>{mudo ? '🔇 Mudo' : '🎙️ Aberto'}</Btn></div>
            <textarea className="jg-area" rows={3} value={digitado} onChange={(e) => setDigitado(e.target.value)} placeholder={sttSuportado() ? 'O que você falar vira legenda e é avaliado. Se preferir ou se o microfone falhar, escreva aqui.' : 'Seu navegador não transcreve voz: escreva a sua fala aqui (o motor avalia o texto).'} aria-label="Fala por texto" />
            {erro && <small role="alert" style={{ color: '#fca5a5' }}>{erro}</small>}<small style={{ opacity: 0.7 }}>O motor lê o que você disse: foco no tema, números e prazos, respeito e bom uso do tempo.</small>
          </div>)}
        {fase === 'andando' && !minhaVez && falante && falante.uid !== uid && <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><Btn onClick={() => { setSom((x) => !x); void audio.current?.play().catch(() => undefined); }}>{som ? '🔊 Som ligado' : '🔇 Som desligado'}</Btn><div style={{ flex: 1, minWidth: 120 }}><Barra rotulo="Áudio do orador" v={nivelOuv} /></div></div>}
        {/* plateia: reações e voto */}
        {!acabou && <div className="jg-card"><b style={{ fontSize: 13 }}>Plateia</b><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{REACOES.map((e) => <button key={e} className="jg-chip" onClick={() => reagirA(e)} aria-label={`Reagir ${e}`} style={{ fontSize: 20 }}>{e}</button>)}</div>
          {votando && <div style={{ display: 'grid', gap: 6 }}><small style={{ opacity: 0.8 }}>Quem foi melhor na rodada {rodadaAtual! + 1}?</small><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{sala.slots.map((s) => <button key={s.n} className="jg-chip" aria-pressed={meuVoto === s.n} disabled={meuVoto !== undefined} onClick={() => void votar(ELECTION_ID, did, rodadaAtual!, uid, s.n).catch(() => undefined)}>{meuVoto === s.n ? '✔ ' : ''}{s.name}</button>)}</div>{meuVoto !== undefined && <small style={{ opacity: 0.7 }}>Voto registrado.</small>}</div>}</div>}
        {msg && <p role="status" style={{ color: '#fbbf24' }}>{msg}</p>}
        {registrado && <p role="status" style={{ color: '#86efac' }}>✅ {registrado}</p>}
      </div>
      <aside className="deb-side">
        <div className="jg-card"><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><b>{cfg.titulo}</b><button className="botao botao--pequeno" onClick={onSair}>← Salas</button></div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}><button className="botao botao--pequeno" onClick={() => setEditor(true)}>🧑‍💼 Meu personagem</button>{meSlot === null ? <button className="botao botao--pequeno botao--primario" disabled={!cfg.aberto || fase !== 'lobby'} onClick={() => void tomar()}>🎤 Ocupar púlpito</button> : fase === 'lobby' && <button className="botao botao--pequeno" onClick={() => void sairPulpito(ELECTION_ID, did, meSlot)}>Sair do púlpito</button>}</div></div>
        {admin && <div className="jg-card"><b style={{ fontSize: 13 }}>🛠️ Mediador (admin)</b><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {fase === 'lobby' && <Btn primario onClick={iniciar}>▶ Iniciar debate</Btn>}{fase === 'andando' && !acabou && <Btn onClick={() => void pausarDebate(ELECTION_ID, did)}>⏸ Pausar</Btn>}{fase === 'pausado' && st && <Btn primario onClick={() => void retomarDebate(ELECTION_ID, did, st, agora)}>▶ Retomar</Btn>}
          {(fase === 'andando' || fase === 'pausado') && st && !acabou && <Btn onClick={() => void avancarEtapa(ELECTION_ID, did, st.idx, { fase: 'andando', idx: st.idx + 1 })}>⏭ Pular etapa</Btn>}{fase !== 'lobby' && fase !== 'fim' && <Btn onClick={() => { if (confirm('Encerrar o debate agora?')) void encerrarDebate(ELECTION_ID, did); }}>⏹ Encerrar</Btn>}
          <Btn onClick={() => { if (confirm('Apagar esta sala de debate?')) void apagarDebate(ELECTION_ID, did).then(onSair); }}>🗑️ Apagar</Btn></div></div>}
        <div className="jg-card"><b style={{ fontSize: 13 }}>Candidatos ({sala.slots.length}/{cfg.maxParticipantes})</b>{Array.from({ length: cfg.maxParticipantes }, (_, n) => { const s = sala.slots.find((x) => x.n === n); return <div key={n} className={`deb-slot${falanteSlot === n ? ' deb-live' : ''}`}><span style={{ fontSize: 22 }}>{s ? '🧑‍💼' : '▫️'}</span><span style={{ minWidth: 0 }}><b style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s?.name ?? `Púlpito ${n + 1} livre`}</b>{s && falanteSlot === n && <small style={{ color: '#4ade80' }}>falando…</small>}</span>{!s && meSlot === null && fase === 'lobby' && <button className="botao botao--pequeno" onClick={() => void tomar(n)}>Ocupar</button>}</div>; })}</div>
        {fase !== 'lobby' && rt.length > 0 && <div className="jg-card"><b style={{ fontSize: 13 }}>Roteiro</b><div style={{ maxHeight: 220, overflowY: 'auto', display: 'grid', gap: 3, fontSize: 12 }}>{rt.map((e) => <div key={e.idx} style={{ display: 'flex', justifyContent: 'space-between', gap: 6, opacity: st && e.idx < st.idx ? 0.45 : 1, fontWeight: st && e.idx === st.idx && !acabou ? 800 : 400, color: st && e.idx === st.idx && !acabou ? '#4ade80' : undefined }}><span>{e.idx + 1}. {NOMES[e.tipo]}{e.rodada !== undefined ? ` (rod. ${e.rodada + 1})` : ''}</span><span>{sala.slots.find((s) => s.n === e.slot)?.name ?? '—'} · {e.seg}s</span></div>)}</div></div>}
        <div className="jg-card"><b style={{ fontSize: 13 }}>Plateia ({sala.plateia.length})</b><div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', fontSize: 12 }}>{sala.plateia.slice(0, 40).map((p) => <span key={p.uid} className="deb-badge" style={{ background: '#1e293b' }}>{p.name}</span>)}{!sala.plateia.length && <span style={{ opacity: 0.6 }}>Ninguém ainda.</span>}</div></div>
        {acabou && placar.length > 0 && <div className="jg-card" style={{ animation: 'jg-rise .4s both' }}><b>🏆 Resultado</b>{placar.map((p, i) => <div key={p.slot} style={{ display: 'grid', gap: 4, padding: '6px 0', borderTop: i ? '1px solid #2c3441' : 0 }}><div style={{ display: 'flex', justifyContent: 'space-between' }}><b>{['🥇', '🥈', '🥉'][i] ?? `${i + 1}º`} {sala.slots.find((s) => s.n === p.slot)?.name ?? `Púlpito ${p.slot + 1}`}</b><b className="mono">{Math.round(p.total * 100)}</b></div><Barra rotulo="Motor (o que disse)" v={p.motor} /><Barra rotulo="Plateia" v={p.plateia} />{i === 0 && p.resumo.slice(0, 3).map((t) => <small key={t} style={{ color: t.startsWith('✔') ? '#86efac' : '#fca5a5' }}>{t}</small>)}</div>)}</div>}
      </aside>
      {editor && <AvatarEditor inicial={sala.avatares[uid]} onSalvar={(a) => salvarAvatar(ELECTION_ID, uid, a)} onClose={() => setEditor(false)} />}
    </div>
  );
}
