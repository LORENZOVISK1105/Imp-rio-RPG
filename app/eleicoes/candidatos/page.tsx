'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { STATUS_LABEL } from '@/lib/candidacy';
import { useAuth } from '@/lib/auth';
import { useCandidacies } from '@/lib/data';
import { ELECTION_ID } from '@/lib/firebase';
import { OFFICE_LABEL, OFFICES, type CandOffice } from '@/lib/seats';
import { STATES, UFS, type UF } from '@/lib/states';
import { useApuracao } from '@/lib/store';
import type { Candidate } from '@/lib/types';
import { Cabecalho, Cartao, Vazio, grade } from '@/components/ui2/kit';
import { Santinho } from '@/components/ui2/Santinho';

interface Row { office: CandOffice; uf?: UF; c: Candidate }
/** CANDIDATOS — a lista oficial (montada pelo motor depois do registro) e, antes disso, as candidaturas em análise. */
export default function Candidatos() {
  const { user } = useAuth(), { races, meta } = useApuracao(), all = useCandidacies(ELECTION_ID, user?.uid, true);
  const [office, setOffice] = useState<CandOffice | ''>(''), [uf, setUf] = useState<UF | ''>('');
  const rows = useMemo<Row[]>(() => {
    const out: Row[] = races.presidente.map((c) => ({ office: 'presidente', c }));
    for (const o of ['governador', 'senador', 'deputado'] as const) for (const u of UFS) (races[o]?.[u] ?? []).forEach((c) => out.push({ office: o, uf: u, c }));
    return out;
  }, [races]);
  const show = rows.filter((r) => (!office || r.office === office) && (!uf || r.uf === uf));
  const pend = all.filter((c) => c.status === 'pendente' && (!office || c.office === office) && (!uf || c.uf === uf)), out = all.filter((c) => c.status === 'indeferida');
  const grupos = OFFICES.map((o) => ({ o, list: show.filter((r) => r.office === o) })).filter((g) => g.list.length);
  const hasUf = rows.some((r) => r.uf);
  return (
    <>
      <Cabecalho titulo="Candidatos" acoes={<Link className="botao botao--primario" href="/candidatura">Minha candidatura</Link>} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '4px 0 12px' }}>
        <select className="campo__selecao" value={office} onChange={(e) => setOffice(e.target.value as CandOffice | '')} aria-label="Cargo"><option value="">Todos os cargos</option>{OFFICES.map((o) => <option key={o} value={o}>{OFFICE_LABEL[o]}</option>)}</select>
        {hasUf || all.some((c) => c.uf) ? <select className="campo__selecao" value={uf} onChange={(e) => setUf(e.target.value as UF | '')} aria-label="Estado"><option value="">Todos os estados</option>{UFS.map((u) => <option key={u} value={u}>{u} · {STATES[u].name}</option>)}</select> : null}
      </div>
      {meta?.judgedAt ? <p className="mono" style={{ opacity: 0.7, fontSize: 12 }}>Lista oficial publicada pelo motor em {new Date(meta.judgedAt).toLocaleString('pt-BR')}.</p> : null}
      {grupos.map(({ o, list }) => (
        <Cartao key={o} titulo={OFFICE_LABEL[o]} rotulo={`${list.length} candidato${list.length === 1 ? '' : 's'} deferido${list.length === 1 ? '' : 's'}`}>
          <div style={grade(300)}>{list.map(({ c, uf: u }) => <Santinho key={c.id} name={c.name} number={c.number} party={c.party} color={c.color} photo={c.photo} office={o} uf={u} slogan={c.slogan} vice={c.vice} status="DEFERIDA" />)}</div>
        </Cartao>
      ))}
      {pend.length > 0 && (
        <Cartao titulo="Candidaturas em análise" rotulo="Aguardando o motor">
          <div style={grade(300)}>{pend.map((c) => <Santinho key={c.uid} name={c.name} number={c.number} party={c.party} partyName={c.partyName} color={c.color} photo={c.thumb} office={c.office} uf={c.uf} slogan={c.slogan} vice={c.vice} status={STATUS_LABEL[c.status]} compact />)}</div>
        </Cartao>
      )}
      {out.length > 0 && (
        <Cartao titulo="Indeferidas" rotulo="Fora da lista"><ul style={{ display: 'grid', gap: 4 }}>{out.map((c) => <li key={c.uid}><b>{c.name}</b> ({OFFICE_LABEL[c.office]}{c.uf ? ` · ${c.uf}` : ''}) — <span style={{ opacity: 0.8 }}>{c.reason}</span></li>)}</ul></Cartao>
      )}
      {grupos.length === 0 && pend.length === 0 && <Cartao><Vazio icone="i-pessoas">Ainda não há candidaturas. Quando o registro abrir, quem quiser disputar monta a candidatura em “Minha candidatura”.</Vazio></Cartao>}
    </>
  );
}
