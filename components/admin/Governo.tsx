'use client';
import { useMemo, useState } from 'react';
import { empossarMandato, removerMandato, saveGovCfg } from '@/lib/actions';
import { onValue, ref, set } from 'firebase/database';
import { useEffect } from 'react';
import { db } from '@/lib/firebase';
import { anunciar } from '@/lib/useAutoDiscord';
import { useGovernos } from '@/lib/govData';
import { ELECTION_ID } from '@/lib/firebase';
import { AREAS, GOV_DEFAULT, type Cargo } from '@/lib/jogo/governo';
import { useApuracao } from '@/lib/store';
import { useEco } from '@/lib/useEco';
import { Aviso, Campo, Cartao, Vazio } from '@/components/ui2/kit';
import { Barra } from '@/components/jogo/kit';

/** Admin do GOVERNO: dar posse (manual), ritmo das situações, e acompanhar cada governo. O motor faz o resto: ninguém escreve “o que aconteceu”. */
export function GovernoAdmin() {
  const { now, cmap } = useApuracao(), eco = useEco(), { parsed, vivos } = useGovernos(now || Date.now(), eco.ctx?.w.ind), [msg, setMsg] = useState<{ t: 'sucesso' | 'erro'; s: string } | null>(null), [cand, setCand] = useState(''), [cargo, setCargo] = useState<Cargo>('governador'), [uf, setUf] = useState('');
  const [turno, setTurno] = useState(String(parsed.cfg.turnoMs / 3_600_000)), [prazo, setPrazo] = useState(String(parsed.cfg.prazoTurnos)), [ativo, setAtivo] = useState(parsed.cfg.ativo);
  const jogadores = useMemo(() => Object.values(cmap).filter((c) => c.uid), [cmap]);
  const run = async (f: () => Promise<unknown>, ok: string) => { setMsg(null); try { await f(); setMsg({ t: 'sucesso', s: ok }); } catch (e) { setMsg({ t: 'erro', s: (e as Error).message || 'Falhou.' }); } };
  const [hook, setHook] = useState(''), [hookAtivo, setHookAtivo] = useState(true);
  useEffect(() => onValue(ref(db, `elections/${ELECTION_ID}/motorDiscord`), (s) => { const v = s.val() as { url?: string; ativo?: boolean } | null; setHook(v?.url ?? ''); setHookAtivo(v?.ativo !== false); }, () => undefined), []);
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {msg && <Aviso tipo={msg.t}>{msg.s}</Aviso>}
      <Cartao titulo="Discord do motor" rotulo="O motor avisa sozinho: crises, omissões, movimentos e resultado de debate">
        <Campo rotulo="Webhook do Discord" ajuda="Cole o link do webhook do canal. Ele fica guardado só para admins e nunca aparece no site público."><input className="campo__entrada" type="password" autoComplete="off" value={hook} onChange={(e) => setHook(e.target.value)} placeholder="https://discord.com/api/webhooks/…" /></Campo>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={hookAtivo} onChange={(e) => setHookAtivo(e.target.checked)} style={{ width: 20, height: 20 }} /> Anúncios automáticos ligados</label>
        <small style={{ opacity: 0.7 }}>Os anúncios saem enquanto houver um admin com o site aberto. Cada evento é anunciado uma única vez.</small>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><button className="botao botao--primario" onClick={() => void run(() => set(ref(db, `elections/${ELECTION_ID}/motorDiscord`), { url: hook.trim(), ativo: hookAtivo }), 'Discord do motor salvo.')}>Salvar</button><button className="botao" onClick={() => void run(async () => { const ok = await anunciar({ key: 'teste', at: Date.now(), emoji: '🧠', cor: 0x22c55e, titulo: 'O motor está conectado', texto: 'Quando algo importante acontecer no jogo (crise, omissão, movimento, resultado de debate), o motor avisa aqui sozinho.' }); if (!ok) throw new Error('Não consegui enviar. Salve o webhook e confira o link.'); }, 'Mensagem de teste enviada.')}>Enviar teste</button></div>
      </Cartao>
      <Cartao titulo="Ritmo do governo" rotulo="Como o motor cobra os governantes">
        <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))' }}>
          <Campo rotulo="Horas por turno" ajuda="A cada turno chega uma situação nova (e o orçamento a cada 6 turnos)."><input type="number" min={0.2} max={168} step={0.5} className="campo__entrada" value={turno} onChange={(e) => setTurno(e.target.value)} /></Campo>
          <Campo rotulo="Prazo para responder (turnos)" ajuda="Passou do prazo sem resposta = omissão, que derruba o governo."><input type="number" min={1} max={20} className="campo__entrada" value={prazo} onChange={(e) => setPrazo(e.target.value)} /></Campo>
        </div>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} style={{ width: 20, height: 20 }} /> Governo ativo (desligar pausa situações, omissões e efeitos na economia)</label>
        <small style={{ opacity: 0.7 }}>Padrão: {GOV_DEFAULT.turnoMs / 3_600_000} h por turno e {GOV_DEFAULT.prazoTurnos} turnos de prazo. Mudar o ritmo vale daqui para frente para todos os governos.</small>
        <button className="botao botao--primario" onClick={() => void run(() => saveGovCfg(ELECTION_ID, { turnoMs: Math.round(Number(turno) * 3_600_000), prazoTurnos: Number(prazo), ativo }), 'Ritmo do governo salvo.')}>Salvar ritmo</button>
      </Cartao>
      <Cartao titulo="Posse" rotulo="A posse é automática quando a apuração termina; use isto para casos especiais">
        <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))' }}>
          <Campo rotulo="Quem"><select className="campo__selecao" value={cand} onChange={(e) => setCand(e.target.value)}><option value="">Escolha…</option>{jogadores.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.party})</option>)}</select></Campo>
          <Campo rotulo="Cargo"><select className="campo__selecao" value={cargo} onChange={(e) => setCargo(e.target.value as Cargo)}><option value="presidente">Presidente</option><option value="governador">Governador</option><option value="senador">Senador</option></select></Campo>
          {cargo !== 'presidente' && <Campo rotulo="UF"><input className="campo__entrada" maxLength={2} value={uf} onChange={(e) => setUf(e.target.value.toUpperCase())} placeholder="SP" /></Campo>}
        </div>
        <button className="botao botao--primario" disabled={!cand || (cargo !== 'presidente' && uf.length !== 2)} onClick={() => { const c = cmap[cand]; if (c?.uid) void run(() => empossarMandato(ELECTION_ID, { uid: c.uid!, name: c.name, cargo, ...(cargo !== 'presidente' ? { uf: uf as never } : {}), candidateId: c.id }), `${c.name} tomou posse.`); }}>Dar posse</button>
      </Cartao>
      <Cartao titulo={`Governos em exercício (${vivos.length})`} rotulo="Acompanhamento">
        {!vivos.length ? <Vazio>Ninguém em exercício.</Vazio> : <div style={{ display: 'grid', gap: 10 }}>{vivos.map(({ m, e }) => <div key={m.uid} className="jg-card" style={{ border: '1px solid rgba(128,128,128,.3)', borderRadius: 10, padding: 12, display: 'grid', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}><b>{m.name} · {m.cargo}{m.uf ? ` ${m.uf}` : ''}</b><span className="mono">Aprovação {e.aprovacao.toFixed(0)}% · Rejeição {e.rejeicao.toFixed(0)}% · {e.omissoes} omissões · {e.pendentes.length} pendentes</span></div>
          <div style={{ display: 'grid', gap: 4, gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))' }}>{AREAS.map((a) => <Barra key={a.id} rotulo={`${a.emoji} ${a.rotulo}`} v={e.areas[a.id] / 100} />)}</div>
          <div><button className="botao botao--pequeno" onClick={() => { if (confirm(`Remover o mandato de ${m.name}? O histórico de ações é mantido.`)) void run(() => removerMandato(ELECTION_ID, m.uid), 'Mandato removido.'); }}>Encerrar mandato</button></div></div>)}</div>}
      </Cartao>
    </div>
  );
}
