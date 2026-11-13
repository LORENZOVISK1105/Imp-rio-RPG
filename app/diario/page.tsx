'use client';
import Link from 'next/link';
import { useAtos, useConsultas } from '@/lib/data';
import { ELECTION_ID } from '@/lib/firebase';
import { KINDS, type AtoKind } from '@/lib/gabinete';
import { useApuracao } from '@/lib/store';
import { useState } from 'react';
import { AtoView } from '@/components/gabinete/AtoView';
import { Cabecalho, Cartao, Vazio } from '@/components/ui2/kit';

/** DIÁRIO OFICIAL — tudo que o Gabinete publicou, em ordem do mais novo para o mais antigo. */
export default function Diario() {
  const atos = useAtos(ELECTION_ID), votos = useConsultas(ELECTION_ID), { now } = useApuracao(), [k, setK] = useState<AtoKind | ''>('');
  const list = (atos ?? []).filter((a) => !k || a.kind === k);
  return (
    <>
      <Cabecalho titulo="Diário Oficial" acoes={<Link className="botao" href="/gabinete">Gabinete</Link>} />
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}><button className={`botao botao--pequeno${k === '' ? ' botao--primario' : ''}`} onClick={() => setK('')}>Tudo</button>{KINDS.map((x) => <button key={x.id} className={`botao botao--pequeno${k === x.id ? ' botao--primario' : ''}`} onClick={() => setK(x.id)}>{x.emoji} {x.label}</button>)}</div>
      {atos === null ? <p className="mono">Carregando…</p> : list.length === 0 ? <Cartao><Vazio icone="i-documento">Nada publicado ainda. Quando o governante eleito assumir, os decretos, leis e anúncios aparecem aqui.</Vazio></Cartao> : <div style={{ display: 'grid', gap: 14, maxWidth: 760 }}>{list.map((a) => <AtoView key={a.id} ato={a} votos={votos[a.id]} now={now} />)}</div>}
    </>
  );
}
