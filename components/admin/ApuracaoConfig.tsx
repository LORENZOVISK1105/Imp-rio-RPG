'use client';
import { useEffect, useState } from 'react';
import { saveApuracaoConfig, verifyPlan } from '@/lib/actions';
import { clampCountMinutes, COUNT_MANUAL, fmtDuracao } from '@/lib/apuracaoConfig';
import { COUNT_HOURS } from '@/lib/engine/ApurationEngine';
import { ELECTION_ID } from '@/lib/firebase';
import { fmtDT } from '@/lib/calendarFmt';
import { useApuracao } from '@/lib/store';
import { refazerAgora, tentarCongelar, useFreezeStatus } from '@/lib/useAutoFreeze';
import { Aviso, Campo, Cartao } from '@/components/ui2/kit';

/** Admin: quanto tempo a apuração dura (manual × o motor decide), modo de congelamento e conferência do plano. */
export function ApuracaoConfig() {
  const { meta, planData, engine, now } = useApuracao(), fz = useFreezeStatus();
  const [mode, setMode] = useState<'auto' | 'manual'>('auto'), [h, setH] = useState('6'), [m, setM] = useState('0'), [auto, setAuto] = useState(true), [msg, setMsg] = useState<{ t: 'sucesso' | 'erro'; s: string } | null>(null), [busy, setBusy] = useState(false), [chk, setChk] = useState<string | null>(null);
  useEffect(() => { if (!meta) return; setMode(meta.countMode === 'manual' ? 'manual' : 'auto'); if (meta.countMinutes) { setH(String(Math.floor(meta.countMinutes / 60))); setM(String(meta.countMinutes % 60)); } setAuto(meta.autoFreeze !== false); }, [meta?.countMode, meta?.countMinutes, meta?.autoFreeze]); // eslint-disable-line react-hooks/exhaustive-deps
  const minutes = clampCountMinutes((Number(h) || 0) * 60 + (Number(m) || 0)), travado = !!planData, fim = meta && engine ? engine.config.schedule.countEnd : meta && minutes ? meta.countStart + minutes * 60_000 : undefined;
  const run = async (f: () => Promise<unknown>, ok: string) => { setBusy(true); setMsg(null); try { await f(); setMsg({ t: 'sucesso', s: ok }); } catch (e) { setMsg({ t: 'erro', s: (e as Error).message }); } setBusy(false); };
  if (!meta) return <Cartao titulo="Duração da apuração" rotulo="Disponível depois de iniciar a temporada"><p style={{ opacity: 0.8 }}>Inicie a temporada para configurar a apuração.</p></Cartao>;
  return (
    <Cartao titulo="Duração e controle da apuração" rotulo={travado ? 'Apuração em andamento · travado 🔒' : 'Configure antes de a apuração começar'}>
      <div style={{ display: 'grid', gap: 12 }}>
        <div role="radiogroup" aria-label="Quem decide a duração" style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))' }}>
          <label className={`botao${mode === 'auto' ? ' botao--primario' : ''}`} style={{ display: 'grid', gap: 2, textAlign: 'left', cursor: travado ? 'not-allowed' : 'pointer', height: 'auto', padding: 12 }}><input type="radio" hidden name="cm" checked={mode === 'auto'} disabled={travado} onChange={() => setMode('auto')} /><b>🤖 O motor decide</b><small>Como hoje: sorteia entre {COUNT_HOURS.min} e {COUNT_HOURS.max} h pela semente pública da apuração. Ninguém sabe antes.</small></label>
          <label className={`botao${mode === 'manual' ? ' botao--primario' : ''}`} style={{ display: 'grid', gap: 2, textAlign: 'left', cursor: travado ? 'not-allowed' : 'pointer', height: 'auto', padding: 12 }}><input type="radio" hidden name="cm" checked={mode === 'manual'} disabled={travado} onChange={() => setMode('manual')} /><b>⏱️ Eu escolho a duração</b><small>Você define quanto tempo a contagem leva (de {COUNT_MANUAL.minMin} min a {COUNT_MANUAL.maxMin / 60} h). A curva realista (começa devagar, cauda longa) se ajusta a esse tempo.</small></label>
        </div>
        {mode === 'manual' && <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <Campo rotulo="Horas"><input type="number" min={0} max={72} className="campo__entrada" value={h} disabled={travado} onChange={(e) => setH(e.target.value)} style={{ width: 90 }} /></Campo>
          <Campo rotulo="Minutos"><input type="number" min={0} max={59} className="campo__entrada" value={m} disabled={travado} onChange={(e) => setM(e.target.value)} style={{ width: 90 }} /></Campo>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{[30, 60, 120, 240, 480, 720].map((x) => <button key={x} type="button" className="botao botao--pequeno" disabled={travado} onClick={() => { setH(String(Math.floor(x / 60))); setM(String(x % 60)); }}>{fmtDuracao(x)}</button>)}</div>
        </div>}
        <p style={{ fontSize: 14 }}>{travado ? <>Duração em vigor: <b>{engine ? fmtDuracao(Math.round((engine.config.schedule.countEnd - engine.config.schedule.countStart) / 60_000)) : '…'}</b>{fim ? <> · termina {fmtDT(fim)}</> : null}</> : mode === 'manual' ? (minutes ? <>A apuração começará {fmtDT(meta.countStart)} e terminará {fmtDT(meta.countStart + minutes * 60_000)} (<b>{fmtDuracao(minutes)}</b>).</> : <b style={{ color: '#f87171' }}>Informe uma duração válida.</b>) : <>O motor sorteará entre {COUNT_HOURS.min} e {COUNT_HOURS.max} h quando a apuração começar.</>}</p>
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', cursor: travado ? 'not-allowed' : 'pointer' }}><input type="checkbox" checked={auto} disabled={travado} onChange={(e) => setAuto(e.target.checked)} style={{ marginTop: 4, width: 20, height: 20 }} /><span><b>Congelar o plano automaticamente</b> (recomendado)<br /><small style={{ opacity: 0.75 }}>Qualquer jogador logado inicia a apuração na hora marcada, mesmo sem nenhum admin online — assim ela nunca fica parada em 0%. O plano pode ser conferido abaixo. Desligue para o modo seguro: só um admin inicia.</small></span></label>
        {msg && <Aviso tipo={msg.t}>{msg.s}</Aviso>}
        {!travado && <button type="button" className="botao botao--primario" disabled={busy || (mode === 'manual' && !minutes)} onClick={() => void run(() => saveApuracaoConfig(ELECTION_ID, { mode, minutes: minutes ?? undefined, autoFreeze: auto }), 'Configuração da apuração salva.')}>Salvar configuração</button>}
        <div className="jg-card" style={{ border: '1px solid rgba(128,128,128,.3)', borderRadius: 10, padding: 12, display: 'grid', gap: 8 }}>
          <b>Conferência do plano</b>
          {!travado ? <small style={{ opacity: 0.75 }}>{now >= meta.countStart ? 'A hora da apuração chegou e ainda não há plano.' : 'O plano é criado sozinho quando a apuração começar.'}{fz.error ? ` Último erro: ${fz.error}` : ''}</small> : <small>Plano gravado. {fz.verify ? (fz.verify.votos ? '✔ A contagem de votos do plano bate com as cédulas.' : '⚠️ A contagem do plano NÃO bate com as cédulas.') : 'Ainda não conferido.'}{fz.verify && !fz.verify.opiniao ? ' (A opinião difere da recalculada: pode ser pesquisa publicada depois.)' : ''}</small>}
          {chk && <small>{chk}</small>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {!travado && now >= meta.countStart && <button type="button" className="botao botao--primario" onClick={() => void tentarCongelar(ELECTION_ID)}>Iniciar a apuração agora</button>}
            {travado && <button type="button" className="botao" onClick={() => void verifyPlan(ELECTION_ID).then((v) => { useFreezeStatus.getState().set({ verify: v }); setChk(v.detalhe.join(' ') || 'Tudo certo.'); }).catch((e) => setChk((e as Error).message))}>Conferir plano agora</button>}
            {travado && <button type="button" className="botao botao--perigo" onClick={() => { if (confirm('Apagar o plano e refazer a conta a partir das cédulas? A contagem recomeça do zero e a duração pode mudar.')) void refazerAgora(ELECTION_ID); }}>Refazer plano (emergência)</button>}
          </div>
        </div>
      </div>
    </Cartao>
  );
}
