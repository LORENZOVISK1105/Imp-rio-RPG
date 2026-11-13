/**
 * GABINETE PRESIDENCIAL — o que o eleito (e só ele) publica: decretos, leis, medidas provisórias, nomeações, pronunciamentos, anúncios e consultas populares.
 * Cada ato é DADOS (um tipo + campos). Daqui saem os três "templates": a página do Diário Oficial no site, o embed do Discord (faixa colorida, banner,
 * texto grande, campos, rodapé) e a mensagem do WhatsApp (negrito/itálico/monoespaçado do próprio WhatsApp). Tudo puro e testável.
 */
export type AtoKind = 'decreto' | 'lei' | 'mp' | 'nomeacao' | 'pronunciamento' | 'anuncio' | 'consulta' | 'emergencia' | 'veto' | 'indulto';
export interface KindDef { id: AtoKind; label: string; emoji: string; color: number; hex: string; numbered: boolean; hint: string; /** tem artigos? */ articles: boolean; extra?: 'pessoa' | 'consulta' }
export const KINDS: KindDef[] = [
  { id: 'decreto', label: 'Decreto', emoji: '📜', color: 0x34d399, hex: '#34d399', numbered: true, articles: true, hint: 'Ato do chefe do governo com força imediata: organiza a máquina pública.' },
  { id: 'lei', label: 'Lei sancionada', emoji: '⚖️', color: 0x60a5fa, hex: '#60a5fa', numbered: true, articles: true, hint: 'O texto da lei, com artigos, sancionada pelo governante.' },
  { id: 'mp', label: 'Medida provisória', emoji: '⚡', color: 0xfbbf24, hex: '#fbbf24', numbered: true, articles: true, hint: 'Vale já, em caráter de urgência.' },
  { id: 'nomeacao', label: 'Nomeação', emoji: '🏛️', color: 0xa78bfa, hex: '#a78bfa', numbered: true, articles: false, hint: 'Nomeia um jogador para um cargo (ministério, secretaria…). Mostra a foto dele.', extra: 'pessoa' },
  { id: 'pronunciamento', label: 'Pronunciamento', emoji: '🎙️', color: 0xf472b6, hex: '#f472b6', numbered: false, articles: false, hint: 'Fala oficial à nação, em texto.' },
  { id: 'anuncio', label: 'Anúncio', emoji: '📣', color: 0x38bdf8, hex: '#38bdf8', numbered: false, articles: false, hint: 'Comunicado curto: obra, programa, notícia do governo.' },
  { id: 'consulta', label: 'Consulta popular', emoji: '🗳️', color: 0xf97316, hex: '#f97316', numbered: false, articles: false, hint: 'Pergunta ao povo. Os eleitores respondem Sim / Não / Abstenção aqui no site, com placar ao vivo.', extra: 'consulta' },
  { id: 'emergencia', label: 'Estado de emergência', emoji: '🚨', color: 0xef4444, hex: '#ef4444', numbered: true, articles: true, hint: 'Declara emergência (enchente, greve, crise…) e as medidas excepcionais.' },
  { id: 'veto', label: 'Veto', emoji: '🛑', color: 0xdc2626, hex: '#dc2626', numbered: true, articles: false, hint: 'Recusa um projeto e explica as razões.' },
  { id: 'indulto', label: 'Indulto', emoji: '🕊️', color: 0xe2e8f0, hex: '#e2e8f0', numbered: true, articles: false, hint: 'Perdão oficial, com as razões.' },
];
export const KIND: Record<AtoKind, KindDef> = Object.fromEntries(KINDS.map((k) => [k.id, k])) as Record<AtoKind, KindDef>;

/** Conteúdo ESTRUTURADO (o formato dos prints): seções numeradas com subtítulos e tópicos “rótulo: texto”, nota, tabela-resumo, conclusão e fecho. */
export interface Item { rotulo: string; texto: string }
export interface Grupo { subtitulo: string; itens: Item[] }
export interface Secao { titulo: string; grupos: Grupo[]; notas: string[] }
export interface Tabela { titulo: string; colunas: string[]; linhas: string[][] }
export interface Ato {
  id: string; kind: AtoKind; at: number; /** número do ato no ano, só nos que têm número */ number?: number; year: number;
  title: string; ementa: string; body: string; articles: string[]; vigencia?: string; image?: string;
  by: { uid: string; name: string; cargo: string }; pessoa?: { uid: string; name: string; cargo: string; photo?: string }; consulta?: { pergunta: string; ate: number };
  secoes?: Secao[]; tabela?: Tabela; conclusao?: string; fecho?: string;
  sent?: { discord?: boolean; whatsapp?: boolean };
  /** GABINETE RPG: medidas do catálogo (mexem na economia e na aprovação), projeto de origem (sanção/veto), assinatura de próprio punho e escopo estadual */
  medidas?: string[]; projetoId?: string; assinatura?: import('./rpg').Assin; escopo?: 'federal' | 'estadual'; ufs?: import('./states').UF[];
}
export const MAX = { title: 90, ementa: 220, body: 1800, article: 400, articles: 30, secoes: 8, grupos: 6, itens: 12, nota: 500, cell: 60, linhas: 12, colunas: 5 } as const;
export const newId = () => `${Date.now().toString(36)}${Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
/** "Decreto nº 007/2026" */
export const numeral = (a: Pick<Ato, 'kind' | 'number' | 'year'>) => (KIND[a.kind].numbered && a.number ? `${KIND[a.kind].label} nº ${String(a.number).padStart(3, '0')}/${a.year}` : KIND[a.kind].label);
export const nextNumber = (atos: Ato[], kind: AtoKind, year: number) => 1 + Math.max(0, ...atos.filter((a) => a.kind === kind && a.year === year).map((a) => a.number ?? 0));
export function validateAto(a: Ato): string | null {
  if (!a.title.trim()) return 'Dê um título ao ato.';
  if (a.title.length > MAX.title) return `O título tem no máximo ${MAX.title} caracteres.`;
  if (a.ementa.length > MAX.ementa) return `A ementa tem no máximo ${MAX.ementa} caracteres.`;
  if (a.body.length > MAX.body) return `O texto tem no máximo ${MAX.body} caracteres.`;
  if (a.articles.length > MAX.articles || a.articles.some((x) => x.length > MAX.article)) return `Até ${MAX.articles} artigos, de no máximo ${MAX.article} caracteres cada.`;
  const k = KIND[a.kind];
  if (k.articles && !a.articles.some((x) => x.trim())) return 'Escreva pelo menos um artigo.';
  if (!k.articles && !a.body.trim() && a.kind !== 'consulta' && !(a.secoes?.length)) return 'Escreva o texto do ato.';
  if (k.extra === 'pessoa' && !a.pessoa?.name) return 'Escolha quem está sendo nomeado.';
  if (k.extra === 'consulta' && (!a.consulta?.pergunta.trim() || !a.consulta.ate)) return 'Escreva a pergunta e o prazo da consulta.';
  if ((a.secoes?.length ?? 0) > MAX.secoes) return `No máximo ${MAX.secoes} seções.`;
  for (const sc of a.secoes ?? []) { if (sc.grupos.length > MAX.grupos || sc.grupos.some((g) => g.itens.length > MAX.itens || g.itens.some((i) => i.rotulo.length > MAX.cell * 2 || i.texto.length > MAX.article))) return 'Alguma seção está grande demais.'; if (sc.notas.some((n) => n.length > MAX.nota)) return `As notas têm no máximo ${MAX.nota} caracteres.`; }
  if (a.tabela && (a.tabela.colunas.length > MAX.colunas || a.tabela.linhas.length > MAX.linhas || a.tabela.linhas.some((l) => l.length > MAX.colunas || l.some((c) => c.length > MAX.cell)))) return 'A tabela é grande demais.';
  if ((a.conclusao?.length ?? 0) > MAX.nota || (a.fecho?.length ?? 0) > MAX.nota) return `Conclusão e fecho têm no máximo ${MAX.nota} caracteres.`;
  if (a.image && !/^https:\/\/\S{4,480}$/.test(a.image)) return 'A imagem precisa ser um link https.';
  return null;
}

/* ───────────── Estrutura em texto (compartilhada) ───────────── */
const cut = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
/** tabela em blocos monoespaçados: cabe no WhatsApp e no Discord (os dois mostram ``` com fonte fixa) */
export function tabelaMono(t: Tabela, maxW = 34): string {
  const cols = Math.max(t.colunas.length, ...t.linhas.map((l) => l.length)), w: number[] = [];
  const all = [t.colunas, ...t.linhas];
  for (let c = 0; c < cols; c++) w[c] = Math.max(2, ...all.map((r) => (r[c] ?? '').length));
  let total = w.reduce((a, b) => a + b, 0) + 3 * (cols - 1); for (let c = 0; total > maxW && c < 40; c++) { const i = w.indexOf(Math.max(...w)); if (w[i] <= 5) break; w[i]--; total--; }
  const row = (r: string[]) => Array.from({ length: cols }, (_, c) => cut(r[c] ?? '', w[c]).padEnd(w[c])).join(' │ ').trimEnd();
  return [row(t.colunas), w.map((x) => '─'.repeat(x)).join('─┼─'), ...t.linhas.map(row)].join('\n');
}
/* ───────────── Discord ───────────── */
export interface DiscordField { name: string; value: string; inline?: boolean }
export interface DiscordEmbed { color: number; author?: { name: string; icon_url?: string }; title?: string; url?: string; description: string; fields?: DiscordField[]; thumbnail?: { url: string }; image?: { url: string }; footer?: { text: string; icon_url?: string }; timestamp?: string }
export interface DiscordPayload { username: string; avatar_url?: string; content?: string; allowed_mentions: { parse: string[] }; embeds: DiscordEmbed[] }
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
/** escapa o que o Discord leria como formatação no TÍTULO e nos nomes (o corpo é livre: o governante pode usar **negrito**, *itálico*, > citação) */
const esc = (s: string) => s.replace(/([\\`|])/g, '\\$1');
const unix = (t: number) => Math.floor(t / 1000);
const dmy = (t: number) => new Date(t).toLocaleDateString('pt-BR');

export interface Site { url: string; orgName: string; brasao?: string }
export function discordPayload(a: Ato, site: Site, o: { mention?: string } = {}): DiscordPayload {
  const k = KIND[a.kind], title = `${k.emoji} ${numeral(a)}`;
  const art = a.articles.filter((x) => x.trim()).map((x, i) => `**Art. ${i + 1}º** ${x.trim()}`).join('\n\n');
  const lines: string[] = [`## ${esc(a.title)}`];
  if (a.ementa.trim()) lines.push(`*${a.ementa.trim()}*`);
  if (a.body.trim()) lines.push('', a.body.trim());
  if (art) lines.push('', art);
  (a.secoes ?? []).forEach((sc, i) => {
    lines.push('', `### ${i + 1}. ${esc(sc.titulo)}`);
    sc.grupos.forEach((g) => { if (g.subtitulo.trim()) lines.push('', `**${esc(g.subtitulo.trim())}**`); g.itens.filter((x) => x.rotulo.trim() || x.texto.trim()).forEach((x) => lines.push(`• ${x.rotulo.trim() ? `**${esc(x.rotulo.trim())}**` : ''}${x.rotulo.trim() && x.texto.trim() ? ' — ' : ''}${x.texto.trim()}`)); });
    sc.notas.filter((n) => n.trim()).forEach((n) => lines.push('', `> ${n.trim()}`));
  });
  if (a.tabela && a.tabela.colunas.length) lines.push('', `### ${esc(a.tabela.titulo || 'Resumo')}`, '```', tabelaMono(a.tabela), '```');
  if (a.conclusao?.trim()) lines.push('', `**Conclusão:** ${a.conclusao.trim()}`);
  if (a.fecho?.trim()) lines.push('', a.fecho.trim());
  if (a.kind === 'nomeacao' && a.pessoa) lines.unshift(`### 🏛️ ${esc(a.pessoa.name)}`, `**${esc(a.pessoa.cargo)}**`, '');
  if (a.kind === 'consulta' && a.consulta) lines.push('', `### 🗳️ ${esc(a.consulta.pergunta)}`, `Responda no site até <t:${unix(a.consulta.ate)}:F> (<t:${unix(a.consulta.ate)}:R>).`);
  const fields: DiscordField[] = [{ name: '✍️ Assinado por', value: `**${esc(a.by.name)}**\n${esc(a.by.cargo)}`, inline: true }, { name: '📅 Publicado em', value: `<t:${unix(a.at)}:D>\n<t:${unix(a.at)}:t>`, inline: true }];
  if (a.vigencia?.trim()) fields.push({ name: '⏳ Vigência', value: clip(esc(a.vigencia.trim()), 200), inline: true });
  if (a.pessoa && a.kind === 'nomeacao') fields.push({ name: '🎖️ Cargo', value: clip(esc(a.pessoa.cargo), 200), inline: true });
  const embed: DiscordEmbed = {
    color: k.color, author: { name: `${site.orgName} · Gabinete Presidencial`, ...(site.brasao ? { icon_url: site.brasao } : {}) }, title: clip(title, 250), ...(site.url ? { url: `${site.url}/diario#${a.id}` } : {}),
    description: clip(lines.join('\n'), 4000), fields, ...(a.pessoa?.photo ? { thumbnail: { url: a.pessoa.photo } } : {}), ...(a.image ? { image: { url: a.image } } : {}),
    footer: { text: `${k.label} · conteúdo fictício de RPG`, ...(site.brasao ? { icon_url: site.brasao } : {}) }, timestamp: new Date(a.at).toISOString(),
  };
  return { username: clip(`${site.orgName} · Gabinete`, 80), ...(site.brasao ? { avatar_url: site.brasao } : {}), ...(o.mention ? { content: o.mention } : {}), allowed_mentions: { parse: o.mention && /@everyone|@here/.test(o.mention) ? ['everyone'] : [] }, embeds: [embed] };
}

/* ───────────── WhatsApp (*negrito* _itálico_ ~tachado~ ```mono``` > citação) ───────────── */
const wa = (s: string) => s.replace(/\*/g, '∗').replace(/_/g, '‗');
export function whatsappText(a: Ato, site: Site): string {
  const k = KIND[a.kind], line = '━━━━━━━━━━━━━━━━━━', out: string[] = [];
  out.push(`${k.emoji} *${wa(numeral(a)).toUpperCase()}*`, line, `*${wa(a.title)}*`);
  if (a.ementa.trim()) out.push(`_${wa(a.ementa.trim())}_`);
  if (a.kind === 'nomeacao' && a.pessoa) out.push('', `🏛️ *${wa(a.pessoa.name)}*`, `🎖️ ${wa(a.pessoa.cargo)}`);
  if (a.body.trim()) out.push('', a.body.trim().replace(/\*\*/g, '*'));
  a.articles.filter((x) => x.trim()).forEach((x, i) => out.push('', `*Art. ${i + 1}º* ${x.trim()}`));
  (a.secoes ?? []).forEach((sc, i) => {
    out.push('', `*${i + 1}. ${wa(sc.titulo)}*`);
    sc.grupos.forEach((g) => { if (g.subtitulo.trim()) out.push('', `*${wa(g.subtitulo.trim())}*`); g.itens.filter((x) => x.rotulo.trim() || x.texto.trim()).forEach((x) => out.push(`• ${x.rotulo.trim() ? `*${wa(x.rotulo.trim())}*` : ''}${x.rotulo.trim() && x.texto.trim() ? ' - ' : ''}${x.texto.trim()}`)); });
    sc.notas.filter((n) => n.trim()).forEach((n) => out.push('', n.trim().replace(/\*\*/g, '*')));
  });
  if (a.tabela && a.tabela.colunas.length) out.push('', `*${wa(a.tabela.titulo || 'Resumo')}*`, '```', tabelaMono(a.tabela), '```');
  if (a.conclusao?.trim()) out.push('', `*Conclusão:* ${a.conclusao.trim()}`);
  if (a.fecho?.trim()) out.push('', a.fecho.trim());
  if (a.kind === 'consulta' && a.consulta) out.push('', `🗳️ *${wa(a.consulta.pergunta)}*`, `Responda no site até ${dmy(a.consulta.ate)} ${new Date(a.consulta.ate).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`);
  if (a.vigencia?.trim()) out.push('', `⏳ Vigência: ${wa(a.vigencia.trim())}`);
  out.push('', line, `✍️ _${wa(a.by.name)}_ · ${wa(a.by.cargo)}`, `📅 ${dmy(a.at)}`);
  if (site.url) out.push(`🔗 ${site.url}/diario#${a.id}`);
  out.push('```conteúdo fictício de RPG```');
  return out.join('\n').slice(0, 3900);
}
export const waLink = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

/* ───────────── Canais (webhooks) ───────────── */
export interface Canal { id: string; kind: 'discord' | 'whatsapp'; name: string; url: string; /** WhatsApp: cabeçalho de autorização (opcional) e destino (número/grupo) */ token?: string; target?: string; mention?: string }
export const DISCORD_RE = /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;
export const canalProblem = (c: Canal): string | null => {
  if (!c.name.trim()) return 'Dê um nome ao canal.';
  if (c.kind === 'discord' && !DISCORD_RE.test(c.url.trim())) return 'O link do webhook do Discord deve começar com https://discord.com/api/webhooks/…';
  if (c.kind === 'whatsapp' && !/^https:\/\/\S{8,500}$/.test(c.url.trim())) return 'O link do webhook do WhatsApp precisa ser https.';
  return null;
};
export const parseCanais = (json?: string): Canal[] => { try { const v = json ? (JSON.parse(json) as Canal[]) : []; return Array.isArray(v) ? v.filter((c) => c && (c.kind === 'discord' || c.kind === 'whatsapp') && typeof c.url === 'string') : []; } catch { return []; } };
/** o que o servidor manda ao webhook do WhatsApp: formato genérico (serve para Evolution API, Z-API, Whapi, make/n8n…). `{{texto}}` e `{{alvo}}` no corpo personalizado. */
export const waBody = (c: Canal, text: string) => ({ number: c.target ?? '', to: c.target ?? '', chatId: c.target ?? '', phone: c.target ?? '', text, message: text, body: text, textMessage: { text } });
