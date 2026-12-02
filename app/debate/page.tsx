'use client';
import { useState } from 'react';
import { ELECTION_ID } from '@/lib/firebase';
import { useDebates } from '@/lib/debate/data';
import { Aviso, Cabecalho, Cartao, Vazio } from '@/components/ui2/kit';
import { SalaDebate } from '@/components/debate/Sala';

/** DEBATE — palco 3D com microfone, plateia, votação e cronômetro. As salas são criadas pelo admin (Admin → Debate). */
export default function Debate() {
  const salas = useDebates(ELECTION_ID), [sel, setSel] = useState<string | null>(null);
  if (sel) return <><Cabecalho titulo="Debate" /><SalaDebate did={sel} onSair={() => setSel(null)} /></>;
  return (
    <>
      <Cabecalho titulo="Debate" />
      <Aviso tipo="info">Entre como <b>candidato</b> (ocupe um púlpito e fale ao microfone) ou como <b>plateia</b> (assista, reaja e vote). O motor avalia o que cada candidato diz e o desempenho conta na campanha.</Aviso>
      {!salas.length ? <Vazio>Nenhum debate marcado ainda. Quando o admin criar uma sala, ela aparece aqui.</Vazio> : <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', marginTop: 12 }}>{salas.map((s) => <Cartao key={s.id} titulo={s.cfg.titulo} rotulo={s.estado?.fase === 'andando' ? '🔴 ao vivo' : s.estado?.fase === 'fim' ? 'encerrado' : s.estado?.fase === 'pausado' ? '⏸️ pausado' : 'aguardando'}><p style={{ fontSize: 13, opacity: 0.8 }}>{s.cfg.modelo === 'eua' ? 'Formato americano' : 'Formato brasileiro'} · {s.cfg.rodadas} rodadas · {s.cfg.temas.length} temas</p><button className="botao botao--primario" style={{ minHeight: 44 }} onClick={() => setSel(s.id)}>Entrar na sala</button></Cartao>)}</div>}
    </>
  );
}
