'use client';
import { useEffect, useMemo, useState } from 'react';
import { submitCandidacy, withdrawCandidacy } from '@/lib/actions';
import { useAuth } from '@/lib/auth';
import { STATUS_LABEL, normalize, suggestNumber, validateInput, type CandidacyInput } from '@/lib/candidacy';
import { stageAt } from '@/lib/cronograma';
import { fmtDT } from '@/lib/calendarFmt';
import { ELECTION_ID } from '@/lib/firebase';
import { useCandidacies } from '@/lib/data';
import { PARTIES, PARTY } from '@/lib/parties';
import { profileProblem, useProfile } from '@/lib/profile';
import { NUMBER_LEN, OFFICE_LABEL, OFFICES, type CandOffice } from '@/lib/seats';
import { STATES, UFS } from '@/lib/states';
import { useApuracao } from '@/lib/store';
import { Aviso, Cabecalho, Campo, Cartao } from '@/components/ui2/kit';
import { Santinho } from '@/components/ui2/Santinho';
import Link from 'next/link';

const OWN = 'OWN';
/** MINHA CANDIDATURA — o jogador monta a candidatura durante o prazo de registro. Nome e foto vêm do perfil; o motor confere tudo quando o prazo acaba. */
export default function Candidatura() {
  const { user } = useAuth(), profile = useProfile(user?.uid), { meta, now, offices, engine } = useApuracao(), stage = stageAt(meta, now, engine?.config.schedule.countEnd), cargos = offices ?? OFFICES;
  const all = useCandidacies(ELECTION_ID, user?.uid, true), mine = all.find((c) => c.uid === user?.uid);
  const open = stage === 'registro' && meta?.round === 1, problem = profileProblem(profile);
  const [f, setF] = useState<CandidacyInput & { partyKey: string }>({ office: (offices?.[0] ?? 'presidente') as CandOffice, uf: '', number: '', party: 'PDM', partyName: '', color: '#3b82f6', ideology: 0, slogan: '', vice: '', contact: '', partyKey: 'PDM' });
  const [msg, setMsg] = useState<{ t: 'sucesso' | 'erro'; s: string } | null>(null), [busy, setBusy] = useState(false), [loaded, setLoaded] = useState(false);
  useEffect(() => { if (offices && !offices.includes(f.office)) setF((x) => ({ ...x, office: offices[0], number: '' })); }, [offices]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // edita a candidatura existente
    if (mine && mine.status !== 'retirada' && !loaded) { setLoaded(true); setF({ office: mine.office, uf: mine.uf ?? '', number: mine.number, party: mine.party, partyName: mine.partyName, color: mine.color, ideology: mine.ideology, slogan: mine.slogan, vice: mine.vice ?? '', contact: mine.contact ?? '', partyKey: PARTY[mine.party] ? mine.party : OWN }); }
  }, [mine, loaded]);
  useEffect(() => { if (profile?.uf && !f.uf && f.office !== 'presidente') setF((x) => ({ ...x, uf: profile.uf })); }, [profile?.uf, f.office]); // eslint-disable-line react-hooks/exhaustive-deps
  const taken = useMemo(() => all.filter((c) => c.uid !== user?.uid && c.status !== 'retirada' && c.status !== 'indeferida' && c.office === f.office && (f.office === 'presidente' || c.uf === f.uf)).map((c) => c.number), [all, user?.uid, f.office, f.uf]);
  const len = NUMBER_LEN[f.office], own = f.partyKey === OWN, known = PARTY[f.party];
  const set = <K extends keyof CandidacyInput>(k: K, v: CandidacyInput[K]) => setF((x) => ({ ...x, [k]: v }));
  const pickParty = (k: string) => { const p = PARTY[k]; setF((x) => ({ ...x, partyKey: k, party: k === OWN ? '' : k, ...(p ? { partyName: p.name, color: p.color, ideology: p.ideology } : {}) })); };
  const send = async () => {
    setMsg(null); if (!user || !profile) return;
    const input: CandidacyInput = { office: f.office, uf: f.uf, number: f.number, party: f.party, partyName: f.partyName, color: f.color, ideology: f.ideology, slogan: f.slogan, vice: f.vice, contact: f.contact };
    const bad = validateInput(input, profile); if (bad) return setMsg({ t: 'erro', s: bad });
    if (taken.includes(f.number)) return setMsg({ t: 'erro', s: `O número ${f.number} já foi pedido por outro candidato nesta disputa.` });
    setBusy(true);
    try { await submitCandidacy(ELECTION_ID, normalize(user.uid, input, profile)); setMsg({ t: 'sucesso', s: 'Candidatura enviada! O motor confirma tudo quando o registro terminar.' }); }
    catch { setMsg({ t: 'erro', s: 'Não foi possível enviar. O registro pode ter encerrado.' }); } finally { setBusy(false); }
  };
  const retirar = async () => { if (user && confirm('Retirar a sua candidatura?')) { setBusy(true); try { await withdrawCandidacy(ELECTION_ID, user.uid); setLoaded(false); setMsg({ t: 'sucesso', s: 'Candidatura retirada.' }); } finally { setBusy(false); } } };

  return (
    <>
      <Cabecalho titulo="Minha candidatura" acoes={<Link className="botao" href="/eleicoes/candidatos">Ver candidatos</Link>} />
      {!meta ? <Aviso>O cronograma ainda não foi definido pelo administrador.</Aviso> : meta.round === 2 ? <Aviso>O 2º turno não tem registro: disputam só os finalistas.</Aviso> : (
        <Aviso tipo={open ? 'sucesso' : 'alerta'}>{open ? <>Registro aberto até <b>{fmtDT(meta.regEnd!)}</b>.</> : stage === 'antes' ? <>O registro abre em <b>{fmtDT(meta.regStart!)}</b>.</> : 'O registro de candidaturas está encerrado.'}</Aviso>
      )}
      {problem && <Aviso tipo="alerta">{problem} <Link href="/perfil"><b>Abrir meu perfil</b></Link></Aviso>}
      {mine && mine.status !== 'retirada' && (
        <Cartao titulo="Situação" rotulo={STATUS_LABEL[mine.status]}>
          <Santinho name={mine.name} number={mine.number} party={mine.party} partyName={mine.partyName} color={mine.color} photo={mine.thumb} office={mine.office} uf={mine.uf} slogan={mine.slogan} vice={mine.vice} status={STATUS_LABEL[mine.status]} />
          {mine.status === 'indeferida' && <Aviso tipo="erro">{mine.reason}</Aviso>}
          {mine.status === 'deferida' && <Aviso tipo="sucesso">Candidatura deferida pelo motor. Você está na lista oficial.</Aviso>}
          {open && <button type="button" className="botao botao--perigo botao--pequeno" style={{ marginTop: 8 }} disabled={busy} onClick={() => void retirar()}>Retirar candidatura</button>}
        </Cartao>
      )}
      {(open || (mine && mine.status === 'pendente')) && (
        <Cartao titulo={mine && mine.status !== 'retirada' ? 'Editar candidatura' : 'Registrar candidatura'}>
          <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))' }} className="formulario">
            <Campo rotulo="Cargo"><select className="campo__selecao" disabled={!open} value={f.office} onChange={(e) => setF((x) => ({ ...x, office: e.target.value as CandOffice, number: '' }))}>{cargos.map((o) => <option key={o} value={o}>{OFFICE_LABEL[o]}</option>)}</select></Campo>
            {f.office !== 'presidente' && <Campo rotulo="Estado da disputa"><select className="campo__selecao" disabled={!open} value={f.uf} onChange={(e) => set('uf', e.target.value as CandidacyInput['uf'])}><option value="">Escolha…</option>{UFS.map((u) => <option key={u} value={u}>{u} · {STATES[u].name}</option>)}</select></Campo>}
            <Campo rotulo="Partido ou chapa"><select className="campo__selecao" disabled={!open} value={f.partyKey} onChange={(e) => pickParty(e.target.value)}>{PARTIES.map((p) => <option key={p.acronym} value={p.acronym}>{p.acronym} · {p.name}</option>)}<option value={OWN}>Outro — criar partido/chapa própria</option></select></Campo>
            {own && <><Campo rotulo="Sigla (2 a 8)"><input className="campo__entrada" disabled={!open} maxLength={8} value={f.party} onChange={(e) => set('party', e.target.value.toUpperCase())} /></Campo>
              <Campo rotulo="Nome do partido ou chapa"><input className="campo__entrada" disabled={!open} maxLength={60} value={f.partyName} onChange={(e) => set('partyName', e.target.value)} /></Campo>
              <Campo rotulo="Cor"><input type="color" disabled={!open} value={f.color} onChange={(e) => set('color', e.target.value)} style={{ height: 38, width: '100%' }} /></Campo>
              <Campo rotulo={`Posição política: ${f.ideology <= -0.33 ? 'esquerda' : f.ideology >= 0.33 ? 'direita' : 'centro'} (${f.ideology.toFixed(2)})`} ajuda="Diz à máquina onde você “joga”; muda como o eleitorado simulado reage."><input type="range" min={-1} max={1} step={0.05} disabled={!open} value={f.ideology} onChange={(e) => set('ideology', Number(e.target.value))} /></Campo></>}
            <Campo rotulo={`Número de urna (${len} dígitos)`} ajuda={taken.length ? `Já pedidos nesta disputa: ${taken.join(', ')}` : undefined}>
              <span style={{ display: 'flex', gap: 6 }}><input className="campo__entrada mono" disabled={!open} inputMode="numeric" maxLength={len} value={f.number} onChange={(e) => set('number', e.target.value.replace(/\D/g, '').slice(0, len))} /><button type="button" className="botao botao--pequeno" disabled={!open} onClick={() => set('number', suggestNumber(f.office, f.party, taken))}>Sugerir</button></span>
            </Campo>
            <Campo rotulo="Vice (opcional)"><input className="campo__entrada" disabled={!open} maxLength={60} value={f.vice ?? ''} onChange={(e) => set('vice', e.target.value)} /></Campo>
            <Campo rotulo="Contato da campanha (opcional)" ajuda="Grupo de WhatsApp, Discord… onde sua campanha acontece."><input className="campo__entrada" disabled={!open} maxLength={80} value={f.contact ?? ''} onChange={(e) => set('contact', e.target.value)} /></Campo>
            <Campo rotulo={`Lema (${f.slogan.length}/140)`}><input className="campo__entrada" disabled={!open} maxLength={140} value={f.slogan} onChange={(e) => set('slogan', e.target.value)} /></Campo>
          </div>
          {known && <p className="mono" style={{ fontSize: 12, opacity: 0.7 }}>Partido conhecido: cor e posição política já vêm do {known.name}.</p>}
          <div style={{ margin: '12px 0' }}><Santinho name={profile?.name || 'Seu nome'} number={f.number} party={f.party || '—'} partyName={f.partyName} color={f.color} photo={profile?.thumb || profile?.photo} office={f.office} uf={f.office === 'presidente' ? undefined : f.uf || undefined} slogan={f.slogan} vice={f.vice} /></div>
          {msg && <Aviso tipo={msg.t}>{msg.s}</Aviso>}
          <button type="button" className="botao botao--primario" disabled={busy || !open || !!problem} onClick={() => void send()}>{busy ? 'Enviando…' : mine && mine.status !== 'retirada' ? 'Atualizar candidatura' : 'Enviar candidatura'}</button>
        </Cartao>
      )}
      <Cartao titulo="Como o motor confirma" rotulo="Regras">
        <ul style={{ paddingLeft: 18, display: 'grid', gap: 4 }}>
          <li>Nome e foto vêm do seu perfil — sem eles a candidatura é indeferida.</li>
          <li>O número tem os dígitos do cargo e é único na disputa (vale quem registrou primeiro).</li>
          <li>Cada disputa precisa de pelo menos 2 candidaturas deferidas (3 no Senado de 2 vagas) para acontecer.</li>
          <li>Quando o registro termina, o motor julga tudo sozinho e publica a lista oficial de candidatos.</li>
        </ul>
      </Cartao>
    </>
  );
}
