'use client';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { useVoted } from '@/lib/data';
import { ELECTION_ID } from '@/lib/firebase';
import { emptyProfile, photoFromFile, saveProfile, slugHandle, useProfile, type Profile } from '@/lib/profile';
import { STATES, UFS } from '@/lib/states';
import { Aviso, Cabecalho, Campo, Cartao, Retrato } from '@/components/ui2/kit';

/** MEU PERFIL — a identidade do jogador: foto, nome, estado e bio. Na hora de se candidatar, nome e foto vêm daqui. */
export default function Perfil() {
  const { user } = useAuth(), saved = useProfile(user?.uid), voted = useVoted(ELECTION_ID, user?.uid);
  const [p, setP] = useState<Profile | null>(null), [msg, setMsg] = useState<{ t: 'sucesso' | 'erro'; s: string } | null>(null), [busy, setBusy] = useState(false), file = useRef<HTMLInputElement>(null);
  useEffect(() => { if (user && saved !== undefined && !p) setP(saved ?? emptyProfile(user)); }, [user, saved, p]);
  if (!user || !p) return <p className="mono">Carregando…</p>;
  const set = (k: keyof Profile, v: string) => setP({ ...p, [k]: v }), primeira = saved === null;
  const pick = async (f?: File) => { if (!f) return; setMsg(null); try { const r = await photoFromFile(f); setP({ ...p, ...r }); } catch (e) { setMsg({ t: 'erro', s: (e as Error).message }); } };
  const save = async () => {
    setMsg(null);
    if (p.name.trim().length < 3) return setMsg({ t: 'erro', s: 'Digite o seu nome (mínimo de 3 letras).' });
    if (!p.uf) return setMsg({ t: 'erro', s: 'Escolha o seu estado.' });
    setBusy(true);
    try { await saveProfile({ ...p, handle: p.handle || slugHandle(p.name) }); setMsg({ t: 'sucesso', s: 'Perfil salvo.' }); }
    catch { setMsg({ t: 'erro', s: 'Não foi possível salvar. Tente de novo.' }); } finally { setBusy(false); }
  };
  return (
    <>
      <Cabecalho titulo={primeira ? 'Monte o seu perfil' : 'Meu perfil'} />
      {primeira && <Aviso>Bem-vindo! Coloque nome, foto e estado. É com esse perfil que você vota e, se quiser, se candidata.</Aviso>}
      <Cartao titulo="Foto e identidade">
        <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div style={{ display: 'grid', gap: 8, justifyItems: 'center' }}>
            <Retrato src={p.photo} nome={p.name} tam="enorme" />
            <input ref={file} type="file" accept="image/*" hidden onChange={(e) => void pick(e.target.files?.[0])} />
            <button type="button" className="botao botao--pequeno" onClick={() => file.current?.click()}>{p.photo ? 'Trocar foto' : 'Enviar foto'}</button>
            {p.photo && <button type="button" className="botao botao--fantasma botao--pequeno" onClick={() => setP({ ...p, photo: '', thumb: '' })}>Remover</button>}
            <small className="mono" style={{ opacity: 0.7, textAlign: 'center' }}>A foto é recortada em quadrado.</small>
          </div>
          <div className="formulario" style={{ display: 'grid', gap: 12, flex: 1, minWidth: 260 }}>
            <Campo rotulo="Nome (aparece na urna e na apuração)"><input className="campo__entrada" value={p.name} maxLength={60} onChange={(e) => set('name', e.target.value)} autoComplete="name" /></Campo>
            <Campo rotulo="Apelido" ajuda="Como você aparece nos atos e nas nomeações."><input className="campo__entrada" value={p.handle} maxLength={25} onChange={(e) => set('handle', e.target.value)} /></Campo>
            <Campo rotulo="Estado onde você vota" ajuda={voted ? 'Você já votou: o domicílio eleitoral não pode mais mudar.' : 'É nele que você vota. Você pode trocar até depositar a sua cédula.'}>
              <select className="campo__selecao" value={p.uf} disabled={voted === true} onChange={(e) => set('uf', e.target.value)}><option value="">Escolha…</option>{UFS.map((u) => <option key={u} value={u}>{u} · {STATES[u].name}</option>)}</select>
            </Campo>
            <Campo rotulo="Cidade (opcional)"><input className="campo__entrada" value={p.city} maxLength={40} onChange={(e) => set('city', e.target.value)} /></Campo>
            <Campo rotulo="Sobre você (opcional)" ajuda={`${p.bio.length}/280`}><textarea className="campo__entrada" rows={3} maxLength={280} value={p.bio} onChange={(e) => set('bio', e.target.value)} /></Campo>
          </div>
        </div>
        {msg && <Aviso tipo={msg.t}>{msg.s}</Aviso>}
        <div className="formulario__acoes" style={{ marginTop: 12 }}><button type="button" className="botao botao--primario" disabled={busy} onClick={() => void save()}>{busy ? 'Salvando…' : 'Salvar perfil'}</button></div>
      </Cartao>
      <Cartao titulo="Conta"><p>{user.email}</p><p className="mono" style={{ opacity: 0.6, fontSize: 12 }}>ID {user.uid}</p></Cartao>
    </>
  );
}
