'use client';
import { useState } from 'react';
import { ELECTION_ID } from '@/lib/firebase';
import { CFG_PADRAO, duracaoTotal, normalizarCfg, roteiro, type DebateCfg, type Tema } from '@/lib/debate/core';
import { apagarDebate, criarDebate, salvarCfgDebate, useDebates } from '@/lib/debate/data';
import { Aviso, Campo, Cartao, Vazio } from '@/components/ui2/kit';

/** Admin: cria salas de debate e configura formato, tempos, temas e perguntas (o motor sorteia a ordem das perguntas pela semente da sala). */
export function DebateAdmin() {
  const salas = useDebates(ELECTION_ID), [cfg, setCfg] = useState<DebateCfg>(normalizarCfg(CFG_PADRAO)), [editando, setEditando] = useState<string | null>(null), [msg, setMsg] = useState<{ t: 'sucesso' | 'erro'; s: string } | null>(null), [busy, setBusy] = useState(false);
  const set = <K extends keyof DebateCfg>(k: K, v: DebateCfg[K]) => setCfg((c) => ({ ...c, [k]: v })), seg = (k: keyof DebateCfg['seg'], v: number) => setCfg((c) => ({ ...c, seg: { ...c.seg, [k]: v } }));
  const tema = (i: number, f: (t: Tema) => Tema) => setCfg((c) => ({ ...c, temas: c.temas.map((t, k) => (k === i ? f(t) : t)) }));
  const run = async (f: () => Promise<unknown>, ok: string) => { setBusy(true); setMsg(null); try { await f(); setMsg({ t: 'sucesso', s: ok }); } catch (e) { setMsg({ t: 'erro', s: (e as Error).message || 'Falhou.' }); } setBusy(false); };
  const limpo = normalizarCfg(cfg), perguntas = cfg.temas.reduce((s, t) => s + t.perguntas.filter((p) => p.texto.trim()).length, 0), prev = roteiro(limpo, Array.from({ length: Math.min(3, limpo.maxParticipantes) }, (_, i) => i), 'previa'), minutos = Math.round(duracaoTotal(prev) / 60);
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {msg && <Aviso tipo={msg.t}>{msg.s}</Aviso>}
      <Cartao titulo={editando ? 'Editar sala de debate' : 'Nova sala de debate'} rotulo="Formato, tempos e perguntas">
        <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))' }}>
          <Campo rotulo="Título"><input className="campo__entrada" value={cfg.titulo} maxLength={80} onChange={(e) => set('titulo', e.target.value)} /></Campo>
          <Campo rotulo="Formato do palco"><select className="campo__selecao" value={cfg.modelo} onChange={(e) => set('modelo', e.target.value as DebateCfg['modelo'])}><option value="brasil">🇧🇷 Brasileiro (púlpitos em arco)</option><option value="eua">🇺🇸 Americano (púlpitos lado a lado)</option></select></Campo>
          <Campo rotulo="Candidatos (máx.)"><input type="number" min={2} max={6} className="campo__entrada" value={cfg.maxParticipantes} onChange={(e) => set('maxParticipantes', Number(e.target.value))} /></Campo>
          <Campo rotulo="Rodadas de perguntas"><input type="number" min={1} max={8} className="campo__entrada" value={cfg.rodadas} onChange={(e) => set('rodadas', Number(e.target.value))} /></Campo>
        </div>
        <b style={{ fontSize: 13 }}>Tempo de cada etapa (segundos)</b>
        <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))' }}>{([['abertura', 'Abertura'], ['resposta', 'Resposta'], ['replica', 'Réplica'], ['treplica', 'Tréplica'], ['encerramento', 'Encerramento']] as const).map(([k, l]) => <Campo key={k} rotulo={l}><input type="number" min={10} max={300} className="campo__entrada" value={cfg.seg[k]} onChange={(e) => seg(k, Number(e.target.value))} /></Campo>)}</div>
        <b style={{ fontSize: 13 }}>Temas e perguntas ({perguntas} perguntas)</b>
        <div style={{ display: 'grid', gap: 10 }}>{cfg.temas.map((t, i) => <div key={t.id + i} style={{ border: '1px solid rgba(128,128,128,.3)', borderRadius: 10, padding: 10, display: 'grid', gap: 6 }}>
          <div style={{ display: 'flex', gap: 6 }}><input className="campo__entrada" aria-label="Título do tema" value={t.titulo} maxLength={60} onChange={(e) => tema(i, (x) => ({ ...x, titulo: e.target.value }))} style={{ flex: 1 }} /><button className="botao botao--pequeno" onClick={() => set('temas', cfg.temas.filter((_, k) => k !== i))}>Remover tema</button></div>
          {t.perguntas.map((p, k) => <div key={p.id + k} style={{ display: 'flex', gap: 6 }}><input className="campo__entrada" aria-label="Pergunta" value={p.texto} maxLength={280} onChange={(e) => tema(i, (x) => ({ ...x, perguntas: x.perguntas.map((y, z) => (z === k ? { ...y, texto: e.target.value } : y)) }))} style={{ flex: 1 }} /><button className="botao botao--pequeno" aria-label="Remover pergunta" onClick={() => tema(i, (x) => ({ ...x, perguntas: x.perguntas.filter((_, z) => z !== k) }))}>✕</button></div>)}
          <button className="botao botao--pequeno" onClick={() => tema(i, (x) => ({ ...x, perguntas: [...x.perguntas, { id: `q${Date.now().toString(36)}`, tema: x.titulo, texto: '' }] }))}>+ Pergunta</button></div>)}
          <button className="botao" onClick={() => set('temas', [...cfg.temas, { id: `t${Date.now().toString(36)}`, titulo: 'Novo tema', perguntas: [{ id: `q${Date.now().toString(36)}`, tema: 'Novo tema', texto: '' }] }])}>+ Tema</button></div>
        <small style={{ opacity: 0.75 }}>Duração estimada com 3 candidatos: ~{minutos} min. As perguntas são sorteadas entre as cadastradas quando o debate começa (a ordem é decidida pela semente da sala, igual para todos).</small>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={cfg.aberto} onChange={(e) => set('aberto', e.target.checked)} style={{ width: 20, height: 20 }} /> Inscrições nos púlpitos abertas</label>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="botao botao--primario" disabled={busy || perguntas < 1} onClick={() => void run(async () => { if (editando) await salvarCfgDebate(ELECTION_ID, editando, limpo); else await criarDebate(ELECTION_ID, limpo); setEditando(null); }, editando ? 'Debate atualizado.' : 'Sala de debate criada: ela já aparece na página Debate.')}>{editando ? 'Salvar alterações' : 'Criar sala de debate'}</button>
          {editando && <button className="botao" onClick={() => { setEditando(null); setCfg(normalizarCfg(CFG_PADRAO)); }}>Cancelar edição</button>}</div>
      </Cartao>
      <Cartao titulo={`Salas (${salas.length})`} rotulo="Para conduzir o debate, abra a sala em Debate">{!salas.length ? <Vazio>Nenhuma sala criada.</Vazio> : <div style={{ display: 'grid', gap: 8 }}>{salas.map((s) => <div key={s.id} className="jg-card" style={{ border: '1px solid rgba(128,128,128,.3)', borderRadius: 10, padding: 10, display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}><span><b>{s.cfg.titulo}</b><div style={{ fontSize: 12, opacity: 0.75 }}>{s.estado?.fase ?? 'lobby'} · {s.cfg.modelo} · {s.cfg.rodadas} rodadas</div></span><span style={{ display: 'flex', gap: 6 }}><button className="botao botao--pequeno" onClick={() => { setEditando(s.id); setCfg(s.cfg); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Editar</button><button className="botao botao--pequeno" onClick={() => { if (confirm('Apagar esta sala?')) void run(() => apagarDebate(ELECTION_ID, s.id), 'Sala apagada.'); }}>Apagar</button></span></div>)}</div>}</Cartao>
    </div>
  );
}
