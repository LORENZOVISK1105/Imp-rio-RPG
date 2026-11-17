'use client';
import { useMemo, useRef, useState } from 'react';
import { publishAto } from '@/lib/actions';
import { KIND, MAX, newId, nextNumber, numeral, validateAto, whatsappText, waLink, type Ato, type AtoKind } from '@/lib/gabinete';
import { ATO_COM_EFEITO, type Assin } from '@/lib/rpg';
import { tocar } from '@/lib/rpgSound';
import { fmtTick, tickDe } from '@/lib/tick';
import { useTick } from '@/lib/tickStore';
import { PapelAto } from './Documento';
import { enviarAosCanais } from './envio';
import type { Sala } from './tipos';
import { Artigos, Canetaco, Carimbo, Cena, Medidas, confete, fotografar } from './ui';

/** as pastas da mesa: cada uma é um tipo de papel que o presidente pode preencher */
const PASTAS: { kind: AtoKind; sub: string }[] = [
  { kind: 'decreto', sub: 'Força imediata' }, { kind: 'lei', sub: 'Texto de lei' }, { kind: 'mp', sub: 'Urgência' }, { kind: 'emergencia', sub: 'Crise' },
  { kind: 'nomeacao', sub: 'Cargos' }, { kind: 'indulto', sub: 'Perdão' }, { kind: 'pronunciamento', sub: 'À nação' }, { kind: 'consulta', sub: 'Pergunte ao povo' },
];
const MODELO: Partial<Record<AtoKind, { title: string; ementa: string; body?: string; articles?: string[]; vigencia?: string }>> = {
  decreto: { title: 'Institui o Programa Brasil Mais Forte', ementa: 'Cria o programa e define as primeiras metas.', articles: ['Fica instituído o Programa Brasil Mais Forte, de âmbito nacional.', 'Este decreto entra em vigor na data da sua publicação.'], vigencia: 'Imediata' },
  lei: { title: 'Lei da Transparência Eleitoral', ementa: 'Torna públicos os dados da apuração.', articles: ['Todos os boletins de urna serão públicos.', 'Esta lei entra em vigor na data da sua publicação.'] },
  mp: { title: 'Medida emergencial de abastecimento', ementa: 'Garante o abastecimento durante a crise.', articles: ['Ficam suspensas as tarifas de importação de alimentos por 60 dias.'], vigencia: '60 dias, renovável' },
  emergencia: { title: 'Estado de emergência', ementa: 'Declara emergência e medidas excepcionais.', articles: ['Fica declarado estado de emergência por 30 dias.', 'Os órgãos federais ficam autorizados a requisitar os meios necessários.'], vigencia: '30 dias' },
  nomeacao: { title: 'Nomeação para o Ministério', ementa: 'Nomeia o titular da pasta.', body: 'O Presidente da República, usando de suas atribuições, resolve nomear o cidadão abaixo para o cargo indicado.' },
  indulto: { title: 'Indulto natalino', ementa: 'Concede indulto.', body: 'Concedo indulto aos que preencham os requisitos deste ato, em nome da clemência e da justiça.' },
  pronunciamento: { title: 'Pronunciamento à Nação', ementa: '', body: 'Meus caros compatriotas,\n\nHoje assumo o compromisso de governar para todos. **Vamos trabalhar** com transparência, diálogo e responsabilidade.\n\nObrigado.' },
  consulta: { title: 'Consulta popular', ementa: 'O povo decide.', body: 'O governo quer ouvir você antes de decidir.' },
};
const blank = (kind: AtoKind, now: number): Ato => { const m = MODELO[kind]; return { id: newId(), kind, at: now, year: new Date().getFullYear(), title: m?.title ?? '', ementa: m?.ementa ?? '', body: m?.body ?? '', articles: m?.articles ?? (KIND[kind].articles ? [''] : []), vigencia: m?.vigencia, by: { uid: '', name: '', cargo: '' }, ...(kind === 'consulta' ? { consulta: { pergunta: 'Você é a favor da medida?', ate: now + 24 * 3_600_000 } } : {}) }; };
const toLocal = (t?: number) => (t ? new Date(t - new Date(t).getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : '');
const fromLocal = (s: string) => (s ? new Date(s).getTime() : 0);

export interface Rascunho { kind?: AtoKind; title?: string; body?: string; articles?: string[]; ementa?: string; medidas?: string[] }
/** PAPELADA: escolha a pasta → preencha o papel → escolha medidas e destinos → assine (canetaço) → carimbo, Diário e Discord/WhatsApp. */
export function Papelada({ sala, atos, inicial, onClose }: { sala: Sala; atos: Ato[]; inicial?: Rascunho; onClose: () => void }) {
  const [a, setA] = useState<Ato>(() => ({ ...blank(inicial?.kind ?? 'decreto', sala.now), ...(inicial?.title ? { title: inicial.title } : {}), ...(inicial?.body ? { body: inicial.body } : {}), ...(inicial?.ementa ? { ementa: inicial.ementa } : {}), ...(inicial?.articles ? { articles: inicial.articles } : {}) }));
  const [passo, setPasso] = useState<'pasta' | 'papel' | 'assinar' | 'pronto'>(inicial?.kind ? 'papel' : 'pasta'), [medidas, setMedidas] = useState<string[]>(inicial?.medidas ?? []);
  const [pessoa, setPessoa] = useState(''), [cargoP, setCargoP] = useState(''), [diario, setDiario] = useState(true), [sel, setSel] = useState<string[]>([]), [erro, setErro] = useState(''), [falhas, setFalhas] = useState<string[]>([]), [pub, setPub] = useState<Ato | null>(null), [enviado, setEnviado] = useState('');
  const tk = useTick(), foto = useRef<HTMLDivElement>(null), k = KIND[a.kind];
  const set = <K extends keyof Ato>(key: K, v: Ato[K]) => setA((x) => ({ ...x, [key]: v }));
  const comEfeito = ATO_COM_EFEITO.includes(a.kind);
  const pessoaObj = useMemo(() => (a.kind === 'nomeacao' && pessoa ? { uid: pessoa, name: sala.dir.find((d) => d.uid === pessoa)?.name ?? '', cargo: cargoP, photo: `/api/foto/${pessoa}` } : undefined), [a.kind, pessoa, cargoP, sala.dir]);
  const montar = (ass?: Assin): Ato => ({ ...a, by: { uid: sala.uid, name: sala.nome, cargo: sala.cargo }, number: k.numbered ? nextNumber(atos, a.kind, a.year) : undefined, pessoa: pessoaObj, ...(comEfeito && medidas.length ? { medidas } : {}), ...(ass ? { assinatura: ass } : {}) });
  const revisar = () => { const bad = validateAto(montar()); if (bad) { tocar('erro'); setErro(bad); return; } setErro(''); tocar('papel'); setPasso('assinar'); };

  const assinar = async (ass: Assin) => {
    const ato: Ato = { ...montar(ass), at: Date.now() }; setPub(ato);
    try { if (diario) await publishAto(sala.eid, ato); } catch { setErro('Não foi possível publicar no Diário. Confira se você ainda tem acesso ao Gabinete.'); setPub(null); return; }
    tocar('carimbo'); confete(); setPasso('pronto');
    if (sel.length) { // o papel assinado é fotografado e vai como imagem no Discord
      await new Promise((r) => setTimeout(r, 400)); const img = foto.current ? await fotografar(foto.current) : undefined;
      const f = await enviarAosCanais(sala.canais.filter((c) => sel.includes(c.id)), ato, img); setFalhas(f); setEnviado(f.length ? '' : `Enviado a ${sel.length} canal(is).`);
    }
  };
  const reenviar = async (id: string) => { if (!pub) return; const c = sala.canais.find((x) => x.id === id); if (!c) return; const img = foto.current ? await fotografar(foto.current) : undefined; const f = await enviarAosCanais([c], pub, img); setFalhas(f); setEnviado(f.length ? '' : `Reenviado a ${c.name}.`); };

  return (
    <Cena onClose={onClose} titulo="Papelada">
      {passo === 'pasta' && (
        <div className="rpg-cartao" style={{ background: 'rgba(0,0,0,.35)' }}>
          <h3>🗂️ Qual papel vai para a mesa?</h3><p className="rpg-muted">Cada pasta é um tipo de documento. Você escreve, assina de próprio punho e ele sai pelo Diário Oficial (e pelo Discord, se quiser).</p>
          <div className="rpg-esc">{PASTAS.map((p) => <button key={p.kind} type="button" onClick={() => { tocar('papel'); setA(blank(p.kind, sala.now)); setMedidas([]); setPasso('papel'); }}><span style={{ fontSize: 30 }}>{KIND[p.kind].emoji}</span><b>{KIND[p.kind].label}</b><small>{p.sub}</small></button>)}</div>
        </div>
      )}
      {passo === 'papel' && (
        <>
          <div className="rpg-papel">
            <header className="rpg-papel__cab"><b>{k.emoji} {k.label}</b><small>{k.hint}</small></header>
            <label>Título<input maxLength={MAX.title} value={a.title} onChange={(e) => set('title', e.target.value)} /></label>
            <label>Ementa (resumo em uma frase)<input maxLength={MAX.ementa} value={a.ementa} onChange={(e) => set('ementa', e.target.value)} /></label>
            {k.extra === 'pessoa' && <><label>Quem é nomeado<select value={pessoa} onChange={(e) => setPessoa(e.target.value)}><option value="">Escolha um jogador…</option>{sala.dir.map((d) => <option key={d.uid} value={d.uid}>{d.name} ({d.handle})</option>)}</select></label><label>Cargo<input maxLength={80} value={cargoP} onChange={(e) => setCargoP(e.target.value)} placeholder="Ministro da Fazenda" /></label></>}
            {k.extra === 'consulta' && <><label>Pergunta ao povo<input maxLength={160} value={a.consulta?.pergunta ?? ''} onChange={(e) => set('consulta', { pergunta: e.target.value, ate: a.consulta?.ate ?? sala.now + 86_400_000 })} /></label><label>Aberta até<input type="datetime-local" value={toLocal(a.consulta?.ate)} onChange={(e) => set('consulta', { pergunta: a.consulta?.pergunta ?? '', ate: fromLocal(e.target.value) })} /></label></>}
            <label>Texto <span className="rpg-contador">{a.body.length}/{MAX.body}</span><textarea rows={k.articles ? 3 : 7} maxLength={MAX.body} value={a.body} onChange={(e) => set('body', e.target.value)} /></label>
            {k.articles && <Artigos valor={a.articles} onChange={(v) => set('articles', v)} max={MAX.articles} limite={MAX.article} />}
            <label>Vigência (opcional)<input maxLength={80} value={a.vigencia ?? ''} onChange={(e) => set('vigencia', e.target.value)} placeholder="Imediata · 30 dias · até 31/12" /></label>
            {comEfeito && <div style={{ marginTop: 14 }}><b style={{ fontFamily: 'Playfair Display, serif' }}>⚙️ Medidas deste ato</b><p style={{ margin: '2px 0 0', fontSize: 14, opacity: .75 }}>O que o texto de fato faz: cada medida mexe na economia (juros, inflação, PIB…) e na aprovação de cada grupo da população.</p><Medidas valor={medidas} onChange={setMedidas} /></div>}
          </div>
          <div className="rpg-cartao" style={{ background: 'rgba(0,0,0,.35)' }}>
            <b>Destinos</b>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0', minHeight: 36 }}><input type="checkbox" checked={diario} onChange={(e) => setDiario(e.target.checked)} /> 📰 Diário Oficial do site</label>
            {sala.canais.length === 0 ? <p className="rpg-muted">Sem canais cadastrados. Cadastre o webhook do Discord/WhatsApp na aba “Anúncios”.</p> : sala.canais.map((c) => <label key={c.id} style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 36 }}><input type="checkbox" checked={sel.includes(c.id)} onChange={(e) => setSel(e.target.checked ? [...sel, c.id] : sel.filter((x) => x !== c.id))} /> {c.kind === 'discord' ? '💬 Discord' : '🟢 WhatsApp'} · {c.name}</label>)}
            {sel.some((id) => sala.canais.find((c) => c.id === id)?.kind === 'discord') && <p className="rpg-muted" style={{ margin: '4px 0 0' }}>📸 No Discord vai a foto do documento assinado.</p>}
            {erro && <p role="alert" style={{ color: '#fca5a5' }}>{erro}</p>}
            <div className="rpg-linhabtn" style={{ marginTop: 10 }}><button className="rpg-btn rpg-btn--ouro" onClick={revisar}>🖋️ Ir para a assinatura</button><button className="rpg-btn" onClick={() => setPasso('pasta')}>← Trocar de pasta</button></div>
          </div>
        </>
      )}
      {passo === 'assinar' && (
        <>
          <PapelAto ato={montar()} />
          <Canetaco nome={sala.nome} rotulo="Dar o canetaço" aviso="Para valer, escreva o seu nome de próprio punho. O site embeleza a assinatura e o ato entra em vigor." onAssinar={assinar} onCancel={() => setPasso('papel')} />
          {erro && <p role="alert" style={{ color: '#fca5a5' }}>{erro}</p>}
        </>
      )}
      {passo === 'pronto' && pub && (
        <>
          <PapelAto ato={pub} carimbo={<Carimbo cor="verde">Publicado</Carimbo>} />
          <div className="rpg-cartao" style={{ background: 'rgba(0,0,0,.35)' }}>
            <b>✅ {numeral(pub)} em vigor.</b> {diario ? 'Já está no Diário Oficial.' : ''} {enviado}
            {comEfeito && pub.medidas?.length ? <p className="rpg-muted">{tk.on ? <>O ato já está publicado e anunciado, mas os <b>efeitos</b> (aprovação, economia e votos) entram em vigor no tick de <b>{fmtTick(tickDe(pub.at, tk.hora))}</b>.</> : 'Os efeitos já estão sendo aplicados: veja o Painel do governo e a economia nos próximos meses do jogo.'}</p> : null}
            {falhas.map((f) => <p key={f} role="alert" style={{ color: '#fca5a5', margin: '4px 0' }}>⚠️ {f}</p>)}
            <div className="rpg-linhabtn" style={{ marginTop: 8 }}>
              {sala.canais.map((c) => <button key={c.id} className="rpg-btn" onClick={() => void reenviar(c.id)}>{c.kind === 'discord' ? '💬' : '🟢'} Reenviar a {c.name}</button>)}
              <a className="rpg-btn" target="_blank" rel="noopener noreferrer" href={waLink(whatsappText(pub, { url: location.origin, orgName: 'Governo' }))} style={{ display: 'inline-grid', placeItems: 'center', textDecoration: 'none' }}>🟢 Abrir no WhatsApp</a>
              <button className="rpg-btn rpg-btn--ouro" onClick={() => { setA(blank('decreto', Date.now())); setMedidas([]); setPub(null); setSel([]); setEnviado(''); setFalhas([]); setPasso('pasta'); }}>＋ Outro papel</button><button className="rpg-btn" onClick={onClose}>Fechar</button>
            </div>
          </div>
        </>
      )}
      {/* a “fotografia” do papel assinado: fora da tela, sem animação, só para virar PNG */}
      {pub && <div aria-hidden="true" data-sem-foto style={{ position: 'fixed', left: -12000, top: 0, width: 760, pointerEvents: 'none' }}><PapelAto ref={foto} ato={pub} animar={false} carimbo={<Carimbo cor="verde">Publicado</Carimbo>} /></div>}
    </Cena>
  );
}
