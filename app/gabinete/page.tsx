'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { deleteAto, publishAto, registrarAto, saveCanais } from '@/lib/actions';
import { useGovernos } from '@/lib/govData';
import { efeitoAto } from '@/lib/jogo/governo';
import { useAuth } from '@/lib/auth';
import { toLocalInput, fromLocalInput } from '@/lib/calendarFmt';
import { useAtos, useCanais, useDirectory, useGoverno } from '@/lib/data';
import { auth } from '@/lib/firebase';
import { ELECTION_ID } from '@/lib/firebase';
import { KIND, KINDS, MAX, canalProblem, newId, nextNumber, numeral, validateAto, waLink, whatsappText, type Ato, type AtoKind, type Canal } from '@/lib/gabinete';
import { useApuracao } from '@/lib/store';
import { AtoView } from '@/components/gabinete/AtoView';
import { EstruturaEditor } from '@/components/gabinete/Estrutura';
import { DiscordPreview, WhatsAppPreview } from '@/components/gabinete/Previews';
import { Aviso, Cabecalho, Campo, Cartao, GabineteAbas, Ico, Vazio, grade } from '@/components/ui2/kit';

const ORG = process.env.NEXT_PUBLIC_ORG_NAME?.trim() || 'Governo Federal';
const MODELO: Partial<Record<AtoKind, { title: string; ementa: string; body?: string; articles?: string[]; vigencia?: string }>> = {
  decreto: { title: 'Institui o Programa Brasil Mais Forte', ementa: 'Cria o programa e define as primeiras metas.', articles: ['Fica instituído o Programa Brasil Mais Forte, de âmbito nacional.', 'O programa será coordenado diretamente pelo Gabinete Presidencial.', 'Este decreto entra em vigor na data da sua publicação.'], vigencia: 'Imediata' },
  lei: { title: 'Lei da Transparência Eleitoral', ementa: 'Torna públicos os dados da apuração.', articles: ['Todos os boletins de urna serão públicos.', 'Fica proibida a divulgação de resultados parciais fora dos canais oficiais.'] },
  mp: { title: 'Medida emergencial de abastecimento', ementa: 'Garante o abastecimento durante a crise.', articles: ['Ficam suspensas as tarifas de importação de alimentos por 60 dias.'], vigencia: '60 dias, renovável' },
  nomeacao: { title: 'Nomeação para o Ministério', ementa: 'Nomeia o titular da pasta.', body: 'O Presidente da República, usando de suas atribuições, resolve nomear o cidadão abaixo para o cargo indicado.' },
  pronunciamento: { title: 'Pronunciamento à Nação', ementa: '', body: 'Meus caros compatriotas,\n\nHoje assumo o compromisso de governar para todos. **Vamos trabalhar** com transparência, diálogo e responsabilidade.\n\n> Um governo é feito de quem trabalha por ele.\n\nObrigado.' },
  anuncio: { title: 'Obra de modernização anunciada', ementa: 'Novo pacote de investimentos.', body: 'O Governo Federal anuncia um pacote de modernização da infraestrutura. Mais detalhes nos próximos dias.' },
  // (o botão “Modelo estruturado” abaixo preenche seções, tabela e conclusão no formato dos prints)
  consulta: { title: 'Consulta popular', ementa: 'O povo decide.', body: 'O governo quer ouvir você antes de decidir.' },
  emergencia: { title: 'Estado de emergência', ementa: 'Declara emergência e medidas excepcionais.', articles: ['Fica declarado estado de emergência por 30 dias.', 'Os órgãos federais ficam autorizados a requisitar os meios necessários.'], vigencia: '30 dias' },
  veto: { title: 'Veto ao projeto de lei', ementa: 'Veto total por contrariedade ao interesse público.', body: 'Comunico que decidi vetar integralmente o projeto, pelas razões a seguir: o texto cria despesa sem indicar a fonte de receita.' },
  indulto: { title: 'Indulto natalino', ementa: 'Concede indulto.', body: 'Concedo indulto aos condenados que preencham os requisitos deste ato, em nome da clemência e da justiça.' },
};
const blank = (kind: AtoKind): Ato => ({ id: newId(), kind, at: Date.now(), year: new Date().getFullYear(), title: '', ementa: '', body: '', articles: KIND[kind].articles ? [''] : [], by: { uid: '', name: '', cargo: '' } });

/** GABINETE PRESIDENCIAL — só o eleito (e o admin) entra. Escolhe o tipo de ato, escreve, vê a prévia do Site, do Discord e do WhatsApp e publica. */
export default function Gabinete() {
  const { user, role } = useAuth(), gov = useGoverno(ELECTION_ID), govs = useGovernos(Date.now()), meuGov = govs.vivos.find((v) => v.m.uid === user?.uid), { now, meta } = useApuracao(), atos = useAtos(ELECTION_ID) ?? [];
  const eu = gov?.uid === user?.uid, can = eu || role === 'admin', canais = useCanais(ELECTION_ID, can), dir = useDirectory(can);
  const [tab, setTab] = useState<'novo' | 'publicados' | 'canais'>('novo'), [a, setA] = useState<Ato>(() => blank('decreto')), [prev, setPrev] = useState<'site' | 'discord' | 'whatsapp'>('discord');
  const [sel, setSel] = useState<string[]>([]), [diario, setDiario] = useState(true), [msg, setMsg] = useState<{ t: 'sucesso' | 'erro' | 'alerta'; s: string } | null>(null), [busy, setBusy] = useState(false), [cargoPessoa, setCargo] = useState(''), [pessoa, setPessoa] = useState('');
  const site = useMemo(() => ({ url: typeof location !== 'undefined' ? location.origin : '', orgName: ORG, brasao: typeof location !== 'undefined' ? `${location.origin}/logo.png` : undefined }), []);
  const posse = meta?.posse && now < meta.posse && role !== 'admin';

  if (!user) return null;
  if (!can || posse) return (
    <>
      <><Cabecalho titulo="Gabinete Presidencial" /><GabineteAbas atual="atos" /></>
      <Cartao rotulo="Acesso restrito" titulo={gov ? `Governa: ${gov.name}` : 'O Gabinete aguarda o eleito'}>
        <Vazio icone="i-cadeado">{gov ? (posse ? 'O eleito ainda não tomou posse: o Gabinete abre na data da posse.' : 'Só o governante eleito entra aqui. Os atos dele aparecem no Diário Oficial.') : 'Quando a apuração terminar com um presidente eleito, o Gabinete é liberado para ele.'}</Vazio>
        <Link className="botao" href="/diario">Ver o Diário Oficial</Link>
      </Cartao>
    </>
  );

  const k = KIND[a.kind], author = { uid: user.uid, name: gov?.name ?? 'Administrador', cargo: gov ? gov.office : 'Administração' };
  const full: Ato = { ...a, at: a.at, by: author, number: k.numbered ? nextNumber(atos, a.kind, a.year) : undefined, ...(a.kind === 'nomeacao' && pessoa ? { pessoa: { uid: pessoa, name: dir.find((d) => d.uid === pessoa)?.name ?? '', cargo: cargoPessoa, photo: `/api/foto/${pessoa}` } } : { pessoa: undefined }) };
  const set = <K2 extends keyof Ato>(key: K2, v: Ato[K2]) => setA((x) => ({ ...x, [key]: v }));
  const modeloEstruturado = () => setA((x) => ({ ...x, secoes: [{ titulo: 'Primeira fase - Hoje 15h', grupos: [{ subtitulo: 'Infraestrutura em alta:', itens: [{ rotulo: 'Obras: 120', texto: 'frentes abertas em todo o país' }, { rotulo: 'Empregos: 45 mil', texto: 'vagas previstas no primeiro mês' }] }, { subtitulo: 'Cuidados no início:', itens: [{ rotulo: 'Orçamento', texto: 'liberado em três parcelas' }] }], notas: ['*Tradução:* o dinheiro já está na mão, mas a obra só aparece com fiscalização.'] }], tabela: { titulo: 'Resumo pra você', colunas: ['', '15h', '21h'], linhas: [['Obras', '120', '180'], ['Empregos', '45 mil', '70 mil'], ['Risco principal', 'Atraso', 'Custo']] }, conclusao: 'Se o governo mantiver o ritmo, a segunda fase chega mais barata.', fecho: 'O que você achou? Responda no Diário Oficial.' }));
  const pick = (kind: AtoKind) => { const m = MODELO[kind]; setA({ ...blank(kind), ...(m ? { title: m.title, ementa: m.ementa, body: m.body ?? '', articles: m.articles ?? (KIND[kind].articles ? [''] : []), vigencia: m.vigencia } : {}), ...(kind === 'consulta' ? { consulta: { pergunta: 'Você é a favor da medida?', ate: now + 24 * 3_600_000 } } : {}) }); setMsg(null); };
  const token = async () => (await auth.currentUser?.getIdToken()) ?? '';
  const enviar = async (c: Canal, ato: Ato, teste = false) => {
    const r = await fetch('/api/gabinete/enviar', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${await token()}` }, body: JSON.stringify({ ato, canal: c, teste }) });
    const j = (await r.json().catch(() => ({}))) as { error?: string }; if (!r.ok) throw new Error(j.error ?? 'Falha ao enviar.'); 
  };
  const publicar = async () => {
    setMsg(null); const bad = validateAto(full); if (bad) return setMsg({ t: 'erro', s: bad });
    setBusy(true); const falhas: string[] = [];
    try {
      const ato: Ato = { ...full, at: Date.now() };
      if (diario) await publishAto(ELECTION_ID, ato);
      // o MOTOR lê o ato: decretos que atacam um problema real da área melhoram o governo; repetir ou publicar ato vazio rende pouco
      if (meuGov && user) { const rec = govs.parsed.atos[user.uid]?.filter((x) => Date.now() - x.at < 12 * 3_600_000).length ?? 0, ef = efeitoAto(`${ato.title ?? ''}. ${ato.ementa ?? ''}. ${ato.body ?? ''}`, meuGov.e.areas, rec); await registrarAto(ELECTION_ID, user.uid, { area: ef.area, nota: ef.nota, ...(ef.hostil ? { hostil: true } : {}) }).catch(() => undefined); }
      for (const id of sel) { const c = canais.find((x) => x.id === id); if (c) { try { await enviar(c, ato); } catch (e) { falhas.push(`${c.name}: ${(e as Error).message}`); } } }
      setMsg(falhas.length ? { t: 'alerta', s: `Publicado, mas ${falhas.join(' · ')}` } : { t: 'sucesso', s: `${numeral(ato)} publicado${sel.length ? ` e enviado a ${sel.length} canal(is)` : ''}.` });
      if (!falhas.length) { setA(blank(a.kind)); setPessoa(''); setCargo(''); }
    } catch { setMsg({ t: 'erro', s: 'Não foi possível publicar. Confira se você ainda tem acesso ao Gabinete.' }); } finally { setBusy(false); }
  };

  return (
    <>
      <><Cabecalho titulo="Gabinete Presidencial" acoes={<Link className="botao" href="/diario"><Ico id="i-documento" /> Diário Oficial</Link>} /><GabineteAbas atual="atos" /></>
      <div className="abas" role="tablist" style={{ marginBottom: 12 }}>{([['novo', 'Novo ato'], ['publicados', `Publicados (${atos.length})`], ['canais', `Canais (${canais.length})`]] as const).map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className="abas__aba" onClick={() => setTab(id)}>{l}</button>)}</div>
      {tab === 'novo' && (
        <>
          <div style={grade(190)}>{KINDS.map((x) => <button key={x.id} type="button" onClick={() => pick(x.id)} aria-pressed={a.kind === x.id} title={x.hint} className="cartao-jogo" style={{ textAlign: 'left', padding: 10, borderTop: `3px solid ${x.hex}`, outline: a.kind === x.id ? `2px solid ${x.hex}` : 'none', cursor: 'pointer' }}><b>{x.emoji} {x.label}</b><br /><small style={{ opacity: 0.75 }}>{x.hint}</small></button>)}</div>
          <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', marginTop: 12, alignItems: 'start' }}>
            <Cartao titulo={`${k.emoji} ${numeral(full)}`} rotulo="Redigir">
              <div className="formulario" style={{ display: 'grid', gap: 10 }}>
                <button type="button" className="botao botao--pequeno" onClick={modeloEstruturado}>✨ Modelo estruturado (seções, tabela, conclusão)</button>
                <Campo rotulo="Título"><input className="campo__entrada" maxLength={MAX.title} value={a.title} onChange={(e) => set('title', e.target.value)} /></Campo>
                <Campo rotulo="Ementa (resumo em uma frase)"><input className="campo__entrada" maxLength={MAX.ementa} value={a.ementa} onChange={(e) => set('ementa', e.target.value)} /></Campo>
                {k.extra === 'pessoa' && <><Campo rotulo="Quem é nomeado"><select className="campo__selecao" value={pessoa} onChange={(e) => setPessoa(e.target.value)}><option value="">Escolha um jogador…</option>{dir.map((d) => <option key={d.uid} value={d.uid}>{d.name} ({d.handle})</option>)}</select></Campo><Campo rotulo="Cargo"><input className="campo__entrada" maxLength={80} value={cargoPessoa} onChange={(e) => setCargo(e.target.value)} placeholder="Ministro da Fazenda" /></Campo></>}
                {k.extra === 'consulta' && <><Campo rotulo="Pergunta ao povo"><input className="campo__entrada" maxLength={160} value={a.consulta?.pergunta ?? ''} onChange={(e) => set('consulta', { pergunta: e.target.value, ate: a.consulta?.ate ?? now + 86_400_000 })} /></Campo><Campo rotulo="Aberta até"><input type="datetime-local" className="campo__entrada" value={toLocalInput(a.consulta?.ate)} onChange={(e) => set('consulta', { pergunta: a.consulta?.pergunta ?? '', ate: fromLocalInput(e.target.value) })} /></Campo></>}
                <Campo rotulo={`Texto (${a.body.length}/${MAX.body}) — aceita **negrito**, *itálico* e > citação`}><textarea className="campo__entrada" rows={k.articles ? 3 : 7} maxLength={MAX.body} value={a.body} onChange={(e) => set('body', e.target.value)} /></Campo>
                {k.articles && <div style={{ display: 'grid', gap: 6 }}><span className="campo__rotulo">Artigos</span>{a.articles.map((t, i) => <div key={i} style={{ display: 'flex', gap: 6 }}><b style={{ paddingTop: 8 }}>Art. {i + 1}º</b><textarea className="campo__entrada" rows={2} maxLength={MAX.article} style={{ flex: 1 }} value={t} onChange={(e) => set('articles', a.articles.map((x, j) => (j === i ? e.target.value : x)))} /><button type="button" className="botao botao--icone botao--pequeno" aria-label="Remover artigo" onClick={() => set('articles', a.articles.filter((_, j) => j !== i))}><Ico id="i-lixeira" /></button></div>)}<button type="button" className="botao botao--pequeno" disabled={a.articles.length >= MAX.articles} onClick={() => set('articles', [...a.articles, ''])}>+ Artigo</button></div>}
                <EstruturaEditor ato={a} set={set} />
                <Campo rotulo="Vigência (opcional)"><input className="campo__entrada" maxLength={80} value={a.vigencia ?? ''} onChange={(e) => set('vigencia', e.target.value)} placeholder="Imediata · 30 dias · até 31/12" /></Campo>
                <Campo rotulo="Imagem de capa (link https, opcional)" ajuda="Aparece grande no Discord e no Diário."><input className="campo__entrada" value={a.image ?? ''} onChange={(e) => set('image', e.target.value.trim() || undefined)} placeholder="https://…" /></Campo>
              </div>
            </Cartao>
            <div style={{ display: 'grid', gap: 12 }}>
              <Cartao titulo="Prévia" rotulo="Como vai sair">
                <div className="abas" role="tablist" style={{ marginBottom: 8 }}>{(['site', 'discord', 'whatsapp'] as const).map((id) => <button key={id} type="button" role="tab" aria-selected={prev === id} className="abas__aba" onClick={() => setPrev(id)}>{id === 'site' ? 'Diário' : id === 'discord' ? 'Discord' : 'WhatsApp'}</button>)}</div>
                {prev === 'site' && <AtoView ato={{ ...full, by: author }} now={now} />}
                {prev === 'discord' && <DiscordPreview ato={{ ...full, by: author }} site={site} />}
                {prev === 'whatsapp' && <><WhatsAppPreview ato={{ ...full, by: author }} site={site} /><div style={{ display: 'flex', gap: 6, marginTop: 8 }}><button type="button" className="botao botao--pequeno" onClick={() => void navigator.clipboard.writeText(whatsappText({ ...full, by: author }, site))}><Ico id="i-copiar" /> Copiar texto</button><a className="botao botao--pequeno" target="_blank" rel="noopener noreferrer" href={waLink(whatsappText({ ...full, by: author }, site))}>Abrir no WhatsApp</a></div></>}
              </Cartao>
              <Cartao titulo="Publicar" rotulo="Destinos">
                <label className="opcao" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={diario} onChange={(e) => setDiario(e.target.checked)} /> Diário Oficial do site</label>
                {canais.length === 0 && <p style={{ opacity: 0.75, margin: '6px 0' }}>Nenhum canal cadastrado. Adicione o webhook do Discord ou do WhatsApp na aba “Canais”.</p>}
                {canais.map((c) => <label key={c.id} style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '4px 0' }}><input type="checkbox" checked={sel.includes(c.id)} onChange={(e) => setSel(e.target.checked ? [...sel, c.id] : sel.filter((x) => x !== c.id))} /> {c.kind === 'discord' ? '💬' : '🟢'} {c.name}</label>)}
                {msg && <Aviso tipo={msg.t}>{msg.s}</Aviso>}
                <button type="button" className="botao botao--primario botao--largo" disabled={busy} onClick={() => void publicar()}>{busy ? 'Publicando…' : `Publicar ${k.label.toLowerCase()}`}</button>
              </Cartao>
            </div>
          </div>
        </>
      )}
      {tab === 'publicados' && (atos.length === 0 ? <Cartao><Vazio icone="i-documento">Nada publicado ainda.</Vazio></Cartao> : <div style={{ display: 'grid', gap: 12, maxWidth: 760 }}>{atos.map((x) => <div key={x.id} style={{ display: 'grid', gap: 6 }}><AtoView ato={x} now={now} /><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{canais.map((c) => <button key={c.id} type="button" className="botao botao--pequeno" onClick={() => void enviar(c, x).then(() => setMsg({ t: 'sucesso', s: `Reenviado a ${c.name}.` })).catch((e: Error) => setMsg({ t: 'erro', s: e.message }))}>Reenviar → {c.name}</button>)}<button type="button" className="botao botao--perigo botao--pequeno" onClick={() => confirm('Apagar este ato do Diário?') && void deleteAto(ELECTION_ID, x.id)}>Apagar</button></div></div>)}{msg && <Aviso tipo={msg.t}>{msg.s}</Aviso>}</div>)}
      {tab === 'canais' && <Canais canais={canais} onSave={(l) => saveCanais(ELECTION_ID, JSON.stringify(l))} onTest={(c) => enviar(c, full, true)} />}
    </>
  );
}

function Canais({ canais, onSave, onTest }: { canais: Canal[]; onSave: (l: Canal[]) => Promise<void>; onTest: (c: Canal) => Promise<void> }) {
  const [c, setC] = useState<Canal>({ id: newId(), kind: 'discord', name: '', url: '' }), [m, setM] = useState<{ t: 'sucesso' | 'erro'; s: string } | null>(null);
  const add = async () => { const bad = canalProblem(c); if (bad) return setM({ t: 'erro', s: bad }); await onSave([...canais, { ...c, name: c.name.trim(), url: c.url.trim() }]); setC({ id: newId(), kind: c.kind, name: '', url: '' }); setM({ t: 'sucesso', s: 'Canal salvo. Use “Testar” para confirmar.' }); };
  return (
    <div style={{ display: 'grid', gap: 12, maxWidth: 760 }}>
      <Cartao titulo="Canais cadastrados" rotulo="Webhooks">
        {canais.length === 0 ? <Vazio icone="i-link">Nenhum canal ainda.</Vazio> : canais.map((x) => <div key={x.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '6px 0', borderBottom: '1px solid rgba(128,128,128,.25)' }}><b style={{ flex: 1 }}>{x.kind === 'discord' ? '💬' : '🟢'} {x.name}<br /><small className="mono" style={{ opacity: 0.6 }}>{x.url.replace(/(\/webhooks\/\d+\/).+/, '$1••••').slice(0, 60)}</small></b><button type="button" className="botao botao--pequeno" onClick={() => void onTest(x).then(() => setM({ t: 'sucesso', s: `Teste enviado a ${x.name}.` })).catch((e: Error) => setM({ t: 'erro', s: e.message }))}>Testar</button><button type="button" className="botao botao--perigo botao--pequeno" onClick={() => void onSave(canais.filter((y) => y.id !== x.id))}>Remover</button></div>)}
      </Cartao>
      <Cartao titulo="Adicionar canal" rotulo="Novo">
        <div className="formulario" style={{ display: 'grid', gap: 10 }}>
          <Campo rotulo="Tipo"><select className="campo__selecao" value={c.kind} onChange={(e) => setC({ ...c, kind: e.target.value as Canal['kind'] })}><option value="discord">Discord (webhook do canal)</option><option value="whatsapp">WhatsApp (webhook de API)</option></select></Campo>
          <Campo rotulo="Nome do canal"><input className="campo__entrada" value={c.name} maxLength={40} onChange={(e) => setC({ ...c, name: e.target.value })} placeholder="#decretos" /></Campo>
          <Campo rotulo="Link do webhook" ajuda={c.kind === 'discord' ? 'Discord → Configurações do canal → Integrações → Webhooks → Copiar URL.' : 'URL https da sua API de WhatsApp (Evolution API, Z-API, Whapi, make/n8n…). O site envia um POST com o texto pronto.'}><input className="campo__entrada" value={c.url} onChange={(e) => setC({ ...c, url: e.target.value })} placeholder={c.kind === 'discord' ? 'https://discord.com/api/webhooks/…' : 'https://sua-api/enviar'} /></Campo>
          {c.kind === 'discord' && <Campo rotulo="Marcar alguém (opcional)" ajuda="Ex.: @everyone ou <@&ID_DO_CARGO>"><input className="campo__entrada" value={c.mention ?? ''} onChange={(e) => setC({ ...c, mention: e.target.value || undefined })} /></Campo>}
          {c.kind === 'whatsapp' && <><Campo rotulo="Número ou grupo de destino"><input className="campo__entrada" value={c.target ?? ''} onChange={(e) => setC({ ...c, target: e.target.value })} placeholder="5511999999999 ou ID do grupo" /></Campo><Campo rotulo="Chave de acesso da API (opcional)"><input className="campo__entrada" type="password" value={c.token ?? ''} onChange={(e) => setC({ ...c, token: e.target.value })} autoComplete="off" /></Campo></>}
          {m && <Aviso tipo={m.t}>{m.s}</Aviso>}
          <button type="button" className="botao botao--primario" onClick={() => void add()}>Salvar canal</button>
          <small style={{ opacity: 0.7 }}>Os links ficam guardados só para você e o administrador e são usados apenas pelo servidor do site para enviar.</small>
        </div>
      </Cartao>
    </div>
  );
}
