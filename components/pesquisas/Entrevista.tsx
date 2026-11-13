'use client';
import { useEffect, useMemo, useState } from 'react';
import { INSTITUTE } from '@/lib/polls';
import { AVALIACAO, DEMO, MOTIVOS, type Answer, type DemoKey, type Survey } from '@/lib/survey';
import { dropSound, penSound, printSound } from '@/lib/sounds';
import type { Candidate } from '@/lib/types';
import { InstLogo } from '@/components/elections/parts';

type Step = 'intro' | 'demo' | 'spont' | 'est' | 'rej' | 'certeza' | 'aval' | 'aprova' | 'tema' | 'fim';
const CSS = `@keyframes en-card{from{opacity:0;transform:translateX(60px) rotate(3deg)}to{opacity:1;transform:none}}@keyframes en-stamp{0%{transform:scale(2.4) rotate(-20deg);opacity:0}70%{transform:scale(.92) rotate(-8deg);opacity:1}100%{transform:scale(1) rotate(-8deg)}}@keyframes en-in{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}@keyframes en-fly{0%{transform:translateY(0) scale(1);opacity:1}100%{transform:translateY(-220px) scale(.4) rotate(8deg);opacity:0}}@keyframes en-blink{50%{opacity:0}}`;

function Typed({ text }: { text: string }) {
  const [n, setN] = useState(0);
  useEffect(() => { setN(0); const t = setInterval(() => setN((x) => { if (x >= text.length) { clearInterval(t); return x; } return x + 1; }), 16); return () => clearInterval(t); }, [text]);
  return <>{text.slice(0, n)}<i style={{ animation: 'en-blink 1s steps(1) infinite' }}>{n < text.length ? '▍' : ''}</i></>;
}
const chip = (on: boolean): React.CSSProperties => ({ padding: '8px 14px', borderRadius: 999, border: `1px solid ${on ? '#34d399' : '#3a3f46'}`, background: on ? 'rgba(52,211,153,.18)' : '#1b1e23', color: '#fff', cursor: 'pointer', fontWeight: on ? 700 : 500, transition: 'all .15s' });

/**
 * A ENTREVISTA. O eleitor “é abordado” por um pesquisador com uma prancheta digital: o pesquisador pergunta (texto digitado), o eleitor responde tocando em chips, no
 * CARTÃO DE PESQUISA (que desliza na tela, com a ordem sorteada) e carimba quem rejeita. No fim a ficha é carimbada “REGISTRADA” e entregue.
 */
export function Entrevista({ survey, cands, onSubmit, onCancel, count }: { survey: Survey; cands: Candidate[]; onSubmit: (a: Answer) => Promise<void>; onCancel: () => void; count: number }) {
  const inst = INSTITUTE[survey.instituteId], apr = survey.kind === 'aprovacao';
  const steps: Step[] = apr ? ['intro', 'demo', 'aval', 'aprova', 'tema', 'fim'] : ['intro', 'demo', 'spont', 'est', 'rej', 'certeza', 'fim'];
  const [i, setI] = useState(0), step = steps[i];
  const [a, setA] = useState<Answer>({ spont: '', est: '', rej: [], certeza: 'decidido', motivos: [], demo: {} }), [sending, setSending] = useState(false), [err, setErr] = useState(''), [done, setDone] = useState(false);
  const order = useMemo(() => [...cands].sort(() => Math.random() - 0.5), [cands]);
  const q: Record<Step, string> = {
    intro: `Boa tarde! Sou entrevistador(a) do ${inst?.name ?? 'instituto'} e faço uma pesquisa sobre ${apr ? 'a avaliação do governo' : 'as eleições'}. Posso fazer algumas perguntas? Leva uns 2 minutos e a sua resposta é sigilosa.`,
    demo: 'Primeiro, para classificar a entrevista: me conte um pouco sobre você.',
    spont: 'Sem eu mostrar nenhuma lista: se a eleição fosse hoje, em quem você votaria?',
    est: 'Agora vou te mostrar o cartão com os nomes. Em qual deles você votaria?',
    rej: 'E existe algum candidato em quem você NÃO votaria de jeito nenhum? Pode marcar até três.',
    certeza: 'Seu voto já está decidido ou você ainda pode mudar? E o que mais pesa na sua escolha?',
    aval: 'Como você avalia o governo atual?',
    aprova: 'E, no geral, você aprova ou desaprova a maneira como o governo está administrando o país?',
    tema: 'Qual é o problema que mais te preocupa hoje?',
    fim: 'Pronto! Vamos conferir a ficha e eu registro a sua entrevista.',
  };
  const demoOk = (Object.keys(DEMO) as DemoKey[]).every((k) => a.demo[k]);
  const can: Record<Step, boolean> = { intro: true, demo: demoOk, spont: true, est: !!a.est, rej: true, certeza: a.motivos.length > 0 || true, aval: !!a.aval, aprova: !!a.aprova, tema: !!a.tema, fim: true };
  const send = async () => { setSending(true); setErr(''); printSound(); try { await new Promise((r) => setTimeout(r, 1500)); await onSubmit(a); dropSound(); setDone(true); } catch { setErr('Não foi possível registrar. A pesquisa pode ter encerrado ou você já respondeu.'); setSending(false); } };
  const go = (d: number) => { penSound(); setI(Math.max(0, Math.min(steps.length - 1, i + d))); };
  const nome = (id: string) => cands.find((c) => c.id === id)?.name ?? id;

  return (
    <div style={{ maxWidth: 640, margin: '0 auto', color: '#fff' }}>
      <style>{CSS}</style>
      <div style={{ borderRadius: 26, border: '2px solid #3a3f46', background: 'linear-gradient(180deg,#1d2025,#12141a)', boxShadow: '0 30px 70px rgba(0,0,0,.55)', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', background: '#0d0f13', borderBottom: '1px solid #2c3035' }}>
          {inst && <InstLogo id={inst.id} name={inst.name} size={30} />}<b style={{ flex: 1 }}>{inst?.name ?? 'Pesquisa'}<br /><small className="mono" style={{ opacity: 0.6, fontWeight: 400 }}>{survey.title}</small></b>
          <span className="mono" style={{ fontSize: 11, opacity: 0.7 }}>{Math.min(i + 1, steps.length)}/{steps.length}</span>
        </div>
        <div style={{ display: 'flex', gap: 4, padding: '8px 16px 0' }}>{steps.map((_, k) => <i key={k} style={{ flex: 1, height: 4, borderRadius: 2, background: k <= i ? '#34d399' : '#2c3035', transition: 'background .3s' }} />)}</div>
        {done ? (
          <div style={{ padding: 28, textAlign: 'center', display: 'grid', gap: 12, placeItems: 'center' }}>
            <div style={{ width: 150, height: 150, borderRadius: '50%', border: '6px solid #34d399', display: 'grid', placeItems: 'center', fontWeight: 900, color: '#34d399', textAlign: 'center', lineHeight: 1.1, animation: 'en-stamp .6s both' }}>ENTREVISTA<br />REGISTRADA</div>
            <h3 style={{ fontSize: 22, fontWeight: 800 }}>Obrigado pela participação!</h3>
            <p style={{ opacity: 0.8 }}>Sua resposta é sigilosa e já entrou na amostra: agora são <b>{count + 1}</b> entrevistas. O resultado sai no painel quando a pesquisa fechar.</p>
            <button className="botao botao--primario" onClick={onCancel}>Voltar às pesquisas</button>
          </div>
        ) : (
          <div style={{ padding: 18, display: 'grid', gap: 14 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
              <span style={{ width: 44, height: 44, borderRadius: '50%', background: 'linear-gradient(135deg,#34d399,#0ea5e9)', display: 'grid', placeItems: 'center', fontSize: 22, flex: 'none' }} aria-hidden>🧑‍💼</span>
              <div role="status" aria-live="polite" style={{ background: '#242830', borderRadius: '4px 16px 16px 16px', padding: '10px 14px', minHeight: 62, lineHeight: 1.45 }}><Typed text={q[step]} /></div>
            </div>
            <div key={step} style={{ animation: 'en-in .35s both' }}>
              {step === 'intro' && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><button className="botao botao--primario" onClick={() => go(1)}>Sim, pode perguntar</button><button className="botao" onClick={onCancel}>Agora não</button></div>}
              {step === 'demo' && (Object.keys(DEMO) as DemoKey[]).map((k) => <div key={k} style={{ margin: '0 0 10px' }}><small className="mono" style={{ opacity: 0.65, textTransform: 'uppercase', letterSpacing: '.1em' }}>{k === 'faixa' ? 'Idade' : k === 'renda' ? 'Renda familiar' : k === 'religiao' ? 'Religião' : k === 'escolaridade' ? 'Escolaridade' : 'Sexo'}</small><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>{DEMO[k].map((o) => <button key={o} type="button" style={chip(a.demo[k] === o)} onClick={() => { penSound(); setA({ ...a, demo: { ...a.demo, [k]: o } }); }}>{o}</button>)}</div></div>)}
              {step === 'spont' && <div style={{ display: 'grid', gap: 8 }}><input className="campo__entrada" value={a.spont} maxLength={60} onChange={(e) => setA({ ...a, spont: e.target.value })} placeholder="Digite um nome (ou deixe em branco)" /><button type="button" style={chip(a.spont === '')} onClick={() => setA({ ...a, spont: '' })}>Não sei / não quero dizer</button></div>}
              {step === 'est' && (
                <div style={{ background: '#fdfcf8', color: '#0f172a', borderRadius: 10, padding: 10, animation: 'en-card .5s both', boxShadow: '0 12px 30px rgba(0,0,0,.45)', position: 'relative' }} aria-label="Cartão de pesquisa">
                  <p className="mono" style={{ fontSize: 10, letterSpacing: '.25em', textAlign: 'center', borderBottom: '3px double #0f172a', paddingBottom: 6 }}>CARTÃO DE PESQUISA · {survey.office.toUpperCase()}</p>
                  {order.map((c) => { const on = a.est === c.id; return (
                    <button key={c.id} type="button" onClick={() => { penSound(); setA({ ...a, est: c.id }); }} aria-pressed={on} style={{ display: 'grid', gridTemplateColumns: '44px 1fr auto', gap: 10, alignItems: 'center', width: '100%', textAlign: 'left', padding: '8px 6px', borderBottom: '1px solid #cbd5e1', background: on ? '#fef9c3' : 'transparent', position: 'relative' }}>
                      <span style={{ width: 44, height: 44, borderRadius: 6, overflow: 'hidden', background: '#e2e8f0' }}>{c.photo && <img src={c.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}</span>
                      <span><b style={{ textTransform: 'uppercase' }}>{c.name}</b><br /><small style={{ opacity: 0.7 }}>{c.party}</small></span><b className="mono" style={{ color: c.color, fontSize: 18 }}>{c.number}</b>
                      {on && <span aria-hidden style={{ position: 'absolute', right: 56, top: 4, color: '#16a34a', fontSize: 36, fontWeight: 900, animation: 'en-stamp .4s both' }}>✔</span>}</button>); })}
                  <div style={{ display: 'flex', gap: 6, paddingTop: 8, flexWrap: 'wrap' }}>{[['BRANCO', 'Branco / nulo / nenhum'], ['NS', 'Não sei']].map(([id, l]) => <button key={id} type="button" onClick={() => setA({ ...a, est: id })} style={{ ...chip(a.est === id), color: '#0f172a', background: a.est === id ? '#fef08a' : '#f1f5f9', border: '1px solid #94a3b8' }}>{l}</button>)}</div>
                </div>)}
              {step === 'rej' && (
                <div style={{ display: 'grid', gap: 6 }}>
                  {order.map((c) => { const on = a.rej.includes(c.id); return <button key={c.id} type="button" aria-pressed={on} onClick={() => { penSound(); setA({ ...a, rej: on ? a.rej.filter((x) => x !== c.id) : a.rej.length < 3 ? [...a.rej, c.id] : a.rej }); }} style={{ display: 'grid', gridTemplateColumns: '40px 1fr auto', gap: 10, alignItems: 'center', padding: 8, borderRadius: 10, border: `1px solid ${on ? '#ef4444' : '#3a3f46'}`, background: on ? 'rgba(239,68,68,.14)' : '#1b1e23', color: '#fff', position: 'relative', textAlign: 'left' }}><span style={{ width: 40, height: 40, borderRadius: '50%', overflow: 'hidden', background: c.color + '33' }}>{c.photo && <img src={c.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}</span><b>{c.name}</b>{on ? <span style={{ color: '#ef4444', fontSize: 30, fontWeight: 900, animation: 'en-stamp .35s both' }}>✕</span> : <small className="mono" style={{ opacity: 0.5 }}>{c.party}</small>}</button>; })}
                  <button type="button" style={chip(a.rej.length === 0)} onClick={() => setA({ ...a, rej: [] })}>Não rejeito nenhum</button>
                </div>)}
              {step === 'certeza' && (
                <div style={{ display: 'grid', gap: 10 }}>
                  <div style={{ display: 'grid', gap: 8, gridTemplateColumns: '1fr 1fr' }}>{([['decidido', '🔒 Já decidi', 'Meu voto está decidido'], ['pode_mudar', '🔄 Posso mudar', 'Ainda posso mudar']] as const).map(([v, t, s]) => <button key={v} type="button" onClick={() => setA({ ...a, certeza: v })} style={{ ...chip(a.certeza === v), padding: 14, borderRadius: 14, textAlign: 'center' }}><b style={{ display: 'block' }}>{t}</b><small style={{ opacity: 0.75 }}>{s}</small></button>)}</div>
                  <small className="mono" style={{ opacity: 0.65 }}>O QUE MAIS PESA (até 2)</small><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{MOTIVOS.map((m) => { const on = a.motivos.includes(m); return <button key={m} type="button" style={chip(on)} onClick={() => setA({ ...a, motivos: on ? a.motivos.filter((x) => x !== m) : a.motivos.length < 2 ? [...a.motivos, m] : a.motivos })}>{m}</button>; })}</div>
                </div>)}
              {step === 'aval' && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 6 }}>{AVALIACAO.map(([v, l, e]) => <button key={v} type="button" aria-pressed={a.aval === v} onClick={() => { penSound(); setA({ ...a, aval: v }); }} style={{ ...chip(a.aval === v), padding: '14px 4px', borderRadius: 14, display: 'grid', placeItems: 'center', gap: 4, transform: a.aval === v ? 'scale(1.08)' : 'none' }}><span style={{ fontSize: 30 }}>{e}</span><small>{l}</small></button>)}</div>}
              {step === 'aprova' && <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(3,1fr)' }}>{([['aprova', '👍 Aprovo'], ['desaprova', '👎 Desaprovo'], ['ns', '🤷 Não sei']] as const).map(([v, l]) => <button key={v} type="button" onClick={() => setA({ ...a, aprova: v })} style={{ ...chip(a.aprova === v), padding: 16, borderRadius: 14 }}>{l}</button>)}</div>}
              {step === 'tema' && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{MOTIVOS.slice(0, 7).map((m) => <button key={m} type="button" style={chip(a.tema === m)} onClick={() => setA({ ...a, tema: m })}>{m}</button>)}</div>}
              {step === 'fim' && (
                <div style={{ position: 'relative', background: '#fdfcf8', color: '#0f172a', borderRadius: 10, padding: 14, animation: sending ? 'en-fly 1.4s ease-in forwards' : undefined }}>
                  <p className="mono" style={{ fontSize: 10, letterSpacing: '.25em' }}>FICHA DA ENTREVISTA</p>
                  <ul style={{ marginTop: 6, display: 'grid', gap: 3, fontSize: 14 }}>
                    {apr ? <><li>Avaliação: <b>{AVALIACAO.find((x) => x[0] === a.aval)?.[1]}</b></li><li>Governo: <b>{a.aprova}</b></li><li>Maior preocupação: <b>{a.tema}</b></li></> : <><li>Espontânea: <b>{a.spont || 'não sabe'}</b></li><li>Estimulada: <b>{a.est === 'BRANCO' ? 'branco/nulo/nenhum' : a.est === 'NS' ? 'não sabe' : nome(a.est)}</b></li><li>Rejeição: <b>{a.rej.length ? a.rej.map(nome).join(', ') : 'nenhum'}</b></li><li>Certeza: <b>{a.certeza === 'decidido' ? 'voto decidido' : 'pode mudar'}</b>{a.motivos.length ? ` · ${a.motivos.join(', ')}` : ''}</li></>}
                  </ul>
                  {sending && <span style={{ position: 'absolute', right: 16, top: 16, border: '4px solid #16a34a', color: '#16a34a', padding: '4px 10px', fontWeight: 900, animation: 'en-stamp .4s both' }}>REGISTRADA</span>}
                </div>)}
            </div>
            {err && <p role="alert" style={{ color: '#f87171', fontWeight: 700 }}>{err}</p>}
            {step !== 'intro' && <div style={{ display: 'flex', justifyContent: 'space-between' }}><button className="botao" disabled={sending} onClick={() => go(-1)}>← Voltar</button>{step === 'fim' ? <button className="botao botao--primario" disabled={sending} onClick={() => void send()}>{sending ? 'Registrando…' : 'Entregar a prancheta'}</button> : <button className="botao botao--primario" disabled={!can[step]} onClick={() => go(1)}>Próxima →</button>}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
