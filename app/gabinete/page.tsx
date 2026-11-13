'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { useCanais, useDirectory, useGoverno } from '@/lib/data';
import { ELECTION_ID } from '@/lib/firebase';
import { CARGO_LABEL } from '@/lib/rpg';
import { useGoverno$ } from '@/lib/rpgStore';
import { useProfile } from '@/lib/profile';
import { useApuracao } from '@/lib/store';
import { Anuncios } from '@/components/gabinete/Anuncios';
import { AudienciasCidadao } from '@/components/gabinete/rpg/Audiencias';
import { GabineteMandato, Plenario } from '@/components/gabinete/rpg/Congresso';
import { Presidente } from '@/components/gabinete/rpg/Presidente';
import type { Sala } from '@/components/gabinete/rpg/tipos';
import '@/components/gabinete/rpg/rpg.css';
import { Cabecalho, Cartao, Ico, Vazio } from '@/components/ui2/kit';

type Aba = 'rpg' | 'anuncios';
/**
 * GABINETE. O presidente eleito (e o admin) tem DUAS abas: “Gabinete” (o RPG imersivo: papelada com canetaço, caixa de entrada com os projetos do Congresso,
 * audiências, ações, painel) e “Anúncios” (os comunicados fora do RPG para o Diário, Discord e WhatsApp — o modelo de sempre).
 * Senadores, deputados e governadores eleitos têm o seu próprio gabinete; o povo participa das audiências.
 */
export default function Gabinete() {
  const { user, role } = useAuth(), gov = useGoverno(ELECTION_ID), { now, meta } = useApuracao(), profile = useProfile(user?.uid), g = useGoverno$(now);
  const eu = gov?.uid === user?.uid, admin = role === 'admin', presidencia = eu || admin, mand = g.mandatos.find((m) => m.uid === user?.uid);
  const canais = useCanais(ELECTION_ID, presidencia), dir = useDirectory(true), [aba, setAba] = useState<Aba>('rpg'), [tabM, setTabM] = useState<'gab' | 'plen' | 'aud'>('gab');
  const posse = !!meta?.posse && now < meta.posse && !admin;
  const nome = (eu ? gov?.name : undefined) ?? profile?.name ?? mand?.name ?? user?.displayName ?? 'Jogador';
  const sala = useMemo<Sala | null>(() => {
    if (!user) return null;
    return { eid: ELECTION_ID, uid: user.uid, nome: presidencia && !eu ? (profile?.name ?? 'Administrador') : nome, cargo: eu ? (gov?.office ?? 'Presidente') : admin ? 'Administração' : mand ? CARGO_LABEL[mand.office] : 'Cidadão', mandato: mand, canais, dir: dir.map((d) => ({ uid: d.uid, name: d.name, handle: d.handle, uf: d.uf })), now, admin };
  }, [user, presidencia, eu, gov, profile, nome, mand, canais, dir, now, admin]);
  if (!user || !sala) return null;
  const cong = { projetos: g.projetos, decisoes: g.decisoes, derrubadas: g.derrubadas, legisladores: g.legisladores, meusVotos: new Set(Object.entries(g.votantes).filter(([, v]) => v.includes(user.uid)).map(([k]) => k)) };
  const aud = { audiencias: g.audiencias, propostas: g.propostas, vereditos: g.vereditos };
  const topo = <Cabecalho titulo={presidencia ? 'Gabinete Presidencial' : mand ? `Gabinete · ${CARGO_LABEL[mand.office]}` : 'Gabinete'} acoes={<Link className="botao" href="/diario"><Ico id="i-documento" /> Diário Oficial</Link>} />;

  if (presidencia && !posse) return (
    <>
      {topo}
      <div className="rpg rpg-abas" role="tablist" aria-label="Seções do gabinete">{([['rpg', '🏛️ Gabinete (RPG)'], ['anuncios', '📣 Anúncios']] as const).map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={aba === id} onClick={() => setAba(id)}>{l}</button>)}</div>
      {aba === 'rpg' ? <Presidente sala={sala} /> : <><p className="rpg-muted" style={{ marginTop: 0 }}>Comunicados fora do RPG: Diário Oficial, Discord e WhatsApp. Os atos com efeito no jogo (decretos, leis, MPs) são feitos na aba Gabinete.</p><Anuncios /></>}
    </>
  );
  if (mand && (mand.office === 'senador' || mand.office === 'deputado' || mand.office === 'governador')) {
    const leg = mand.office !== 'governador';
    return (
      <>
        {topo}
        <div className="rpg rpg-abas" role="tablist">{([['gab', '🏛️ Gabinete'], ...(leg ? [['plen', '⚔️ Plenário']] : []), ['aud', '🗣️ Audiências']] as const).map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={tabM === id} onClick={() => setTabM(id as typeof tabM)}>{l}</button>)}</div>
        <div className="rpg" style={{ display: 'grid', gap: 14 }}>
          {tabM === 'gab' && <><section className="rpg-sala"><div className="rpg-placa"><span className="rpg-brasao" aria-hidden="true">{leg ? '🏛️' : '🏙️'}</span><div className="rpg-placa__txt"><div className="rpg-placa__cargo">{CARGO_LABEL[mand.office]}{mand.uf ? ` · ${mand.uf}` : ''}</div><h2 className="rpg-placa__nome">{nome}</h2><p className="rpg-placa__sub">{leg ? 'Congresso Nacional' : 'Palácio estadual'}</p></div></div></section><GabineteMandato sala={sala} m={mand} d={cong} /></>}
          {tabM === 'plen' && <Plenario sala={sala} d={cong} m={mand} />}
          {tabM === 'aud' && <AudienciasCidadao sala={sala} d={aud} />}
        </div>
      </>
    );
  }
  return (
    <>
      {topo}
      <Cartao rotulo="Acesso restrito" titulo={gov ? `Governa: ${gov.name}` : 'O Gabinete aguarda o eleito'}>
        <Vazio icone="i-cadeado">{gov ? (posse && eu ? 'O eleito ainda não tomou posse: o Gabinete abre na data da posse.' : 'O gabinete é de quem foi eleito. Os atos aparecem no Diário Oficial, e você pode participar das audiências populares logo abaixo.') : 'Quando a apuração terminar, o Gabinete é liberado para os eleitos.'}</Vazio>
        <Link className="botao" href="/diario">Ver o Diário Oficial</Link>
      </Cartao>
      <div style={{ marginTop: 14 }}><AudienciasCidadao sala={sala} d={aud} /></div>
    </>
  );
}
