'use client';
import { onValue, ref, update } from 'firebase/database';
import { useCallback, useEffect, useState } from 'react';
import { db, ELECTION_ID } from '@/lib/firebase';
import { useApuracao } from '@/lib/store';
import { fmtEm, fmtTick, proximoTick, ultimoTick, type TickCfg } from '@/lib/tick';
import { useTick } from '@/lib/tickStore';
import { Aviso, Cartao } from '@/components/ui2/kit';

interface Estado { segredo?: boolean; cron?: boolean; ligado?: boolean; ultimo?: number | null; erro?: string; banco?: string }
interface Resumo { at: number; tick: number; jogadores: number; acoes: number; recusadas: number; pix: number }
/** PAINEL DO TICK: liga/desliga o “tick das 8h”, mostra se o servidor está pronto e o resultado do último tick. */
export function TickAdmin() {
  const cfg = useTick(), { now } = useApuracao(), [st, setSt] = useState<Estado | null>(null), [resumo, setResumo] = useState<Resumo | null>(null), [msg, setMsg] = useState<{ t: 'sucesso' | 'erro' | 'info'; s: string } | null>(null), [busy, setBusy] = useState(false), [hora, setHora] = useState<number | null>(null);
  useEffect(() => onValue(ref(db, `elections/${ELECTION_ID}/tick/resumo`), (s) => setResumo((s.val() as Resumo | null) ?? null), () => undefined), []);
  const verificar = useCallback(async () => { try { const r = await fetch('/api/motor', { cache: 'no-store' }); setSt((await r.json()) as Estado); } catch { setSt({ erro: 'Não consegui falar com o servidor do site.' }); } }, []);
  useEffect(() => { void verificar(); }, [verificar]);
  const salvar = async (c: Partial<TickCfg>) => { setBusy(true); setMsg(null); try { const n = { on: cfg.on, hora: cfg.hora, bolsaImediata: !!cfg.bolsaImediata, ...c }; await update(ref(db, `elections/${ELECTION_ID}/tick`), n); /* só os campos do admin: ultimo, lock e resumo são do servidor */ setMsg({ t: 'sucesso', s: 'Salvo.' }); } catch { setMsg({ t: 'erro', s: 'Não foi possível salvar (você é admin?).' }); } finally { setBusy(false); } };
  const rodar = async () => { setBusy(true); setMsg(null); try { const r = await fetch('/api/motor', { method: 'POST' }); const j = (await r.json()) as { ok: boolean; motivo?: string; erro?: string; acoes?: number; jogadores?: number }; setMsg(j.ok ? { t: 'sucesso', s: j.motivo === 'em dia' ? 'Já está em dia: o último tick do dia já foi processado.' : j.motivo === 'desligado' ? 'O tick está desligado.' : j.motivo === 'ocupado' ? 'Outro processo está rodando o tick agora.' : `Tick processado: ${j.jogadores ?? 0} jogador(es), ${j.acoes ?? 0} ação(ões).` } : { t: 'erro', s: j.erro ?? 'Falhou.' }); } catch { setMsg({ t: 'erro', s: 'Não consegui falar com o servidor.' }); } finally { setBusy(false); void verificar(); } };
  const t = now || Date.now(), pronto = !!st?.segredo && !st?.erro, dev = ultimoTick(t, cfg.hora), atrasado = cfg.on && (cfg.ultimo ?? 0) < dev;
  return (
    <>
      <Cartao rotulo="Turno do jogo" titulo="Tick diário">
        <p style={{ margin: '0 0 10px' }}>Com o tick ligado, <b>tudo o que os jogadores fazem durante o dia</b> (campanha, economia, leis e ações do Gabinete) <b>só entra no site no próximo tick</b>, às {String(cfg.hora).padStart(2, '0')}h de Brasília. Votar e apurar continuam em tempo real, e os anúncios (Diário, Discord e WhatsApp) saem na hora.</p>
        {!pronto && <Aviso tipo="alerta">{st?.erro ?? (st ? 'O servidor ainda não está pronto: falta a variável FIREBASE_DB_SECRET na Vercel (veja o passo a passo). Enquanto isso, NÃO ligue o tick: as ações ficariam na fila sem ninguém para processar.' : 'Verificando o servidor…')}</Aviso>}
        {pronto && <Aviso tipo="sucesso">Servidor pronto{st?.cron ? ' · cron protegido por CRON_SECRET' : ''}. O Vercel Cron roda todo dia às 8h (11:00 UTC) e, se atrasar, qualquer visita ao site vira o dia.</Aviso>}
        <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
          <label style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 44 }}><input type="checkbox" checked={cfg.on} disabled={busy || (!cfg.on && !pronto)} onChange={(e) => void salvar({ on: e.target.checked })} /> <b>Ligar o tick diário</b></label>
          <label className="campo"><span className="campo__rotulo">Hora do tick (Brasília)</span><span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><select className="campo__selecao" value={hora ?? cfg.hora} onChange={(e) => setHora(+e.target.value)} style={{ maxWidth: 160 }}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}</select><button type="button" className="botao" disabled={busy || hora === null || hora === cfg.hora} onClick={() => void salvar({ hora: hora ?? cfg.hora }).then(() => setHora(null))}>Salvar hora</button></span><small style={{ opacity: 0.7 }}>O cron da Vercel está fixo às 8h. Para outra hora, mude também o horário em vercel.json (UTC = Brasília + 3 h).</small></label>
          <label style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 44 }}><input type="checkbox" checked={!!cfg.bolsaImediata} disabled={busy} onChange={(e) => void salvar({ bolsaImediata: e.target.checked })} /> Compra e venda na bolsa continuam na hora</label>
        </div>
        {msg && <Aviso tipo={msg.t}>{msg.s}</Aviso>}
      </Cartao>
      <div style={{ height: 12 }} />
      <Cartao rotulo="Estado" titulo="O que está acontecendo">
        <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4 }}>
          <li>Tick {cfg.on ? <b style={{ color: '#22c55e' }}>ligado</b> : <b>desligado</b>}</li>
          <li>Próximo tick: <b>{fmtTick(proximoTick(t, cfg.hora))}</b> (em {fmtEm(proximoTick(t, cfg.hora) - t)})</li>
          <li>Último tick processado: <b>{cfg.ultimo ? fmtTick(cfg.ultimo) : 'nenhum ainda'}</b>{atrasado && <> · <b style={{ color: '#f59e0b' }}>atrasado</b> (devia ser {fmtTick(dev)})</>}</li>
          {resumo && <li>Último resumo: {resumo.jogadores} jogador(es), {resumo.acoes} ação(ões) aplicada(s), {resumo.recusadas} recusada(s), {resumo.pix} Pix, rodou em {new Date(resumo.at).toLocaleString('pt-BR')}</li>}
        </ul>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}><button type="button" className="botao botao--primario" disabled={busy || !cfg.on || !pronto} onClick={() => void rodar()}>▶ Virar o dia agora (se estiver atrasado)</button><button type="button" className="botao" onClick={() => void verificar()}>↻ Conferir servidor</button></div>
        <small style={{ display: 'block', marginTop: 8, opacity: 0.7 }}>“Virar o dia” só processa o que foi feito antes do último tick e nunca processa duas vezes o mesmo tick.</small>
      </Cartao>
    </>
  );
}
