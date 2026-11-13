'use client';
import { MAX, type Ato, type Secao, type Tabela } from '@/lib/gabinete';
import { Campo, Ico } from '@/components/ui2/kit';

const emptySecao = (): Secao => ({ titulo: '', grupos: [{ subtitulo: '', itens: [{ rotulo: '', texto: '' }] }], notas: [] });
const emptyTabela = (): Tabela => ({ titulo: 'Resumo', colunas: ['', 'Antes', 'Depois'], linhas: [['', '', '']] });

/** Editor do conteúdo estruturado (o formato dos prints): seções numeradas → subtítulos → tópicos “rótulo — texto”, notas, tabela-resumo, conclusão e fecho. */
export function EstruturaEditor({ ato, set }: { ato: Ato; set: <K extends keyof Ato>(k: K, v: Ato[K]) => void }) {
  const secoes = ato.secoes ?? [], tab = ato.tabela;
  const upd = (i: number, f: (s: Secao) => Secao) => set('secoes', secoes.map((s, j) => (j === i ? f(s) : s)));
  const ib = (t: string) => <button type="button" className="botao botao--icone botao--pequeno" aria-label={t} title={t}><Ico id="i-lixeira" /></button>;
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><b>Seções (1., 2., 3. …)</b><button type="button" className="botao botao--pequeno" disabled={secoes.length >= MAX.secoes} onClick={() => set('secoes', [...secoes, emptySecao()])}>+ Seção</button></div>
      {secoes.map((sc, i) => (
        <div key={i} style={{ border: '1px solid rgba(128,128,128,.35)', borderRadius: 10, padding: 10, display: 'grid', gap: 8 }}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'end' }}><Campo rotulo={`Título da seção ${i + 1}`}><input className="campo__entrada" value={sc.titulo} maxLength={90} onChange={(e) => upd(i, (s) => ({ ...s, titulo: e.target.value }))} placeholder="Primeira sondagem - Hoje 15h" /></Campo><span onClick={() => set('secoes', secoes.filter((_, j) => j !== i))}>{ib('Remover seção')}</span></div>
          {sc.grupos.map((g, gi) => (
            <div key={gi} style={{ display: 'grid', gap: 6, paddingLeft: 8, borderLeft: '3px solid rgba(128,128,128,.3)' }}>
              <Campo rotulo="Subtítulo em negrito (opcional)"><input className="campo__entrada" value={g.subtitulo} maxLength={90} onChange={(e) => upd(i, (s) => ({ ...s, grupos: s.grupos.map((x, k) => (k === gi ? { ...x, subtitulo: e.target.value } : x)) }))} placeholder="Instabilidade muito alta:" /></Campo>
              {g.itens.map((it, ii) => (
                <div key={ii} style={{ display: 'grid', gridTemplateColumns: '1fr 2fr auto', gap: 6 }}>
                  <input className="campo__entrada" aria-label="Rótulo" placeholder="Rótulo (negrito)" value={it.rotulo} maxLength={120} onChange={(e) => upd(i, (s) => ({ ...s, grupos: s.grupos.map((x, k) => (k === gi ? { ...x, itens: x.itens.map((y, m) => (m === ii ? { ...y, rotulo: e.target.value } : y)) } : x)) }))} />
                  <input className="campo__entrada" aria-label="Texto" placeholder="texto do tópico" value={it.texto} maxLength={MAX.article} onChange={(e) => upd(i, (s) => ({ ...s, grupos: s.grupos.map((x, k) => (k === gi ? { ...x, itens: x.itens.map((y, m) => (m === ii ? { ...y, texto: e.target.value } : y)) } : x)) }))} />
                  <button type="button" className="botao botao--icone botao--pequeno" aria-label="Remover tópico" onClick={() => upd(i, (s) => ({ ...s, grupos: s.grupos.map((x, k) => (k === gi ? { ...x, itens: x.itens.filter((_, m) => m !== ii) } : x)) }))}><Ico id="i-lixeira" /></button>
                </div>))}
              <div style={{ display: 'flex', gap: 6 }}><button type="button" className="botao botao--pequeno" disabled={g.itens.length >= MAX.itens} onClick={() => upd(i, (s) => ({ ...s, grupos: s.grupos.map((x, k) => (k === gi ? { ...x, itens: [...x.itens, { rotulo: '', texto: '' }] } : x)) }))}>+ Tópico</button>{sc.grupos.length > 1 && <button type="button" className="botao botao--pequeno botao--fantasma" onClick={() => upd(i, (s) => ({ ...s, grupos: s.grupos.filter((_, k) => k !== gi) }))}>Remover grupo</button>}</div>
            </div>))}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}><button type="button" className="botao botao--pequeno" disabled={sc.grupos.length >= MAX.grupos} onClick={() => upd(i, (s) => ({ ...s, grupos: [...s.grupos, { subtitulo: '', itens: [{ rotulo: '', texto: '' }] }] }))}>+ Subtítulo com tópicos</button></div>
          <Campo rotulo="Nota / “Tradução:” (parágrafo depois da lista; use *negrito*)"><textarea className="campo__entrada" rows={2} maxLength={MAX.nota} value={sc.notas[0] ?? ''} onChange={(e) => upd(i, (s) => ({ ...s, notas: e.target.value ? [e.target.value] : [] }))} /></Campo>
        </div>))}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><b>Tabela-resumo</b>{tab ? <button type="button" className="botao botao--pequeno botao--perigo" onClick={() => set('tabela', undefined)}>Remover tabela</button> : <button type="button" className="botao botao--pequeno" onClick={() => set('tabela', emptyTabela())}>+ Tabela</button>}</div>
      {tab && (
        <div style={{ display: 'grid', gap: 6 }}>
          <Campo rotulo="Título da tabela"><input className="campo__entrada" value={tab.titulo} maxLength={60} onChange={(e) => set('tabela', { ...tab, titulo: e.target.value })} /></Campo>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'separate', borderSpacing: 4 }}><thead><tr>{tab.colunas.map((c, ci) => <th key={ci}><input className="campo__entrada" aria-label={`Coluna ${ci + 1}`} value={c} maxLength={MAX.cell} style={{ minWidth: 90 }} placeholder={ci ? `Coluna ${ci}` : '(vazio)'} onChange={(e) => set('tabela', { ...tab, colunas: tab.colunas.map((x, k) => (k === ci ? e.target.value : x)) })} /></th>)}<th>{tab.colunas.length < MAX.colunas && <button type="button" className="botao botao--pequeno" onClick={() => set('tabela', { ...tab, colunas: [...tab.colunas, ''], linhas: tab.linhas.map((l) => [...l, '']) })}>+ col</button>}</th></tr></thead>
              <tbody>{tab.linhas.map((l, li) => <tr key={li}>{tab.colunas.map((_, ci) => <td key={ci}><input className="campo__entrada" aria-label={`Linha ${li + 1} coluna ${ci + 1}`} value={l[ci] ?? ''} maxLength={MAX.cell} onChange={(e) => set('tabela', { ...tab, linhas: tab.linhas.map((r, k) => (k === li ? tab.colunas.map((__, m) => (m === ci ? e.target.value : r[m] ?? '')) : r)) })} /></td>)}<td><button type="button" className="botao botao--icone botao--pequeno" aria-label="Remover linha" onClick={() => set('tabela', { ...tab, linhas: tab.linhas.filter((_, k) => k !== li) })}><Ico id="i-lixeira" /></button></td></tr>)}</tbody></table>
          </div>
          <button type="button" className="botao botao--pequeno" disabled={tab.linhas.length >= MAX.linhas} onClick={() => set('tabela', { ...tab, linhas: [...tab.linhas, tab.colunas.map(() => '')] })}>+ Linha</button>
        </div>)}
      <Campo rotulo="Conclusão (aparece como “Conclusão:” em negrito)"><textarea className="campo__entrada" rows={2} maxLength={MAX.nota} value={ato.conclusao ?? ''} onChange={(e) => set('conclusao', e.target.value || undefined)} /></Campo>
      <Campo rotulo="Fecho (parágrafo final, ex.: uma pergunta ao leitor)"><textarea className="campo__entrada" rows={2} maxLength={MAX.nota} value={ato.fecho ?? ''} onChange={(e) => set('fecho', e.target.value || undefined)} /></Campo>
    </div>
  );
}

/** a estrutura como aparece no Diário (tabela estilo do print 2) */
export function EstruturaView({ ato }: { ato: Ato }) {
  const strong = (t: string) => t.split(/(\*[^*]+\*)/g).map((p, i) => (/^\*[^*]+\*$/.test(p) ? <b key={i}>{p.slice(1, -1)}</b> : p));
  return (
    <>
      {(ato.secoes ?? []).map((sc, i) => (
        <section key={i} style={{ display: 'grid', gap: 6 }}>
          <h4 style={{ fontSize: 19, fontWeight: 700 }}>{i + 1}. {sc.titulo}</h4>
          {sc.grupos.map((g, gi) => <div key={gi}>{g.subtitulo && <p><b>{g.subtitulo}</b></p>}<ul style={{ paddingLeft: 22, listStyle: 'disc', display: 'grid', gap: 3 }}>{g.itens.filter((x) => x.rotulo || x.texto).map((x, ii) => <li key={ii}>{x.rotulo && <b>{x.rotulo}</b>}{x.rotulo && x.texto ? ' - ' : ''}{x.texto}</li>)}</ul></div>)}
          {sc.notas.map((n, ni) => <p key={ni}>{strong(n)}</p>)}
        </section>))}
      {ato.tabela && ato.tabela.colunas.length > 0 && (
        <section style={{ display: 'grid', gap: 8 }}>
          <h4 style={{ fontSize: 19, fontWeight: 700 }}>{ato.tabela.titulo}</h4>
          <div style={{ overflowX: 'auto', border: '1px solid rgba(128,128,128,.4)', borderRadius: 10 }}>
            <table style={{ borderCollapse: 'collapse', width: '100%' }}><thead><tr>{ato.tabela.colunas.map((c, i) => <th key={i} style={{ textAlign: 'left', padding: '10px 12px', borderBottom: '1px solid rgba(128,128,128,.4)', fontWeight: 400 }}>{c}</th>)}</tr></thead>
              <tbody>{ato.tabela.linhas.map((l, li) => <tr key={li}>{ato.tabela!.colunas.map((_, ci) => <td key={ci} style={{ padding: '10px 12px', borderBottom: li < ato.tabela!.linhas.length - 1 ? '1px solid rgba(128,128,128,.3)' : undefined, fontWeight: ci === 0 ? 700 : 400 }}>{l[ci]}</td>)}</tr>)}</tbody></table>
          </div>
        </section>)}
      {ato.conclusao && <p><b>Conclusão:</b> {ato.conclusao}</p>}
      {ato.fecho && <p>{ato.fecho}</p>}
    </>
  );
}
