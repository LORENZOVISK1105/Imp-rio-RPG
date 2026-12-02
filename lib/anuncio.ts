import type { DiscordPayload, DiscordEmbed, Site } from './gabinete';

/**
 * ANÚNCIO GERAL (Discord) no formato do print de referência: menção opcional (@everyone), UM embed com a barra colorida na esquerda, BANNER grande em cima
 * (com etiqueta, horário, manchete, subtítulo e a faixa “VOTA HOJE …”), título com emoji, corpo, uma linha divisória, um segundo bloco (ex.: “🔴 Às 18h, apuração
 * ao vivo”), botões de link e o rodapé. Tudo é DADO; o mesmo objeto gera a prévia, o banner (PNG) e o payload do webhook.
 */
export interface Bloco { emoji: string; titulo: string; texto: string }
export interface Botao { emoji: string; rotulo: string; url: string }
export interface BannerCfg {
  modo: 'gerado' | 'url' | 'upload' | 'nenhum'; /** link https (modo url) ou data URL da imagem enviada (modo upload) */ url: string;
  /** banner gerado */ tag: string; pill: string; manchete: string; subtitulo: string; faixa: string; faixaItens: string[]; credito: string; fundo: string; tema: string;
}
/** botões: `texto` = links no corpo (funciona em qualquer webhook) · `reais` = botões de link do Discord (só webhook de aplicativo; se recusar, o site reenvia como texto) */
export interface Anuncio { id: string; at: number; botoesModo?: 'texto' | 'reais'; mention: string; cor: string; banner: BannerCfg; emoji: string; titulo: string; corpo: string; blocos: Bloco[]; botoes: Botao[]; rodape: string }
export const AN_MAX = { titulo: 120, corpo: 1500, blocoTexto: 700, blocos: 3, botoes: 5, itens: 10, manchete: 40, subtitulo: 110, tag: 40, pill: 40, faixa: 24, item: 28 } as const;
export const newBanner = (): BannerCfg => ({ modo: 'gerado', url: '', tag: 'ELEIÇÕES 2026', pill: '', manchete: 'Urnas abertas.', subtitulo: 'Eleitores escolhem o presidente até as 18h.', faixa: 'VOTA HOJE', faixaItens: [], credito: '', fundo: '', tema: '#0b1d3a' });
export const newAnuncio = (): Anuncio => ({ id: Math.random().toString(36).slice(2, 10), at: Date.now(), mention: '@everyone', cor: '#dc2626', banner: newBanner(), emoji: '🗳️', titulo: 'Urnas abertas na eleição', corpo: 'Eleitores escolhem o presidente **até as 18h**.\n**Todos os estados** votam hoje.', blocos: [{ emoji: '🔴', titulo: 'Às 18h, apuração ao vivo', texto: 'O resultado sai às **20h50**.' }], botoes: [{ emoji: '🗳️', rotulo: 'Votar agora', url: '' }, { emoji: '👥', rotulo: 'Ver os candidatos', url: '' }], rodape: 'O voto é secreto.' });
/** modelos prontos para cada momento da temporada */
export const MODELOS: { id: string; nome: string; make: () => Anuncio }[] = [
  { id: 'urnas', nome: '🗳️ Urnas abertas', make: newAnuncio },
  { id: 'registro', nome: '📝 Registro de candidaturas', make: () => ({ ...newAnuncio(), emoji: '📝', cor: '#2563eb', mention: '@everyone', banner: { ...newBanner(), tag: 'REGISTRO', manchete: 'Candidaturas abertas.', subtitulo: 'Monte o seu perfil e dispute a eleição.', faixa: 'INSCREVA-SE', tema: '#10264d' }, titulo: 'Registro de candidaturas aberto', corpo: 'Quem quer disputar monta a candidatura **no site**: nome e foto vêm do perfil.', blocos: [{ emoji: '⏳', titulo: 'Prazo', texto: 'O motor confirma tudo quando o registro **terminar**.' }], botoes: [{ emoji: '📝', rotulo: 'Me candidatar', url: '' }], rodape: 'Cada candidatura é conferida pelo motor.' }) },
  { id: 'campanha', nome: '📣 Campanha começou', make: () => ({ ...newAnuncio(), emoji: '📣', cor: '#f59e0b', banner: { ...newBanner(), tag: 'CAMPANHA', manchete: 'Começou a campanha.', subtitulo: 'Comícios, debates e muita conversa nos grupos.', faixa: 'EM CAMPANHA', tema: '#3a2a08' }, titulo: 'A campanha eleitoral começou', corpo: 'Conheça os **candidatos** e escolha com calma.', blocos: [], botoes: [{ emoji: '👥', rotulo: 'Ver os candidatos', url: '' }], rodape: 'Vale tudo, menos fake news.' }) },
  { id: 'apuracao', nome: '🔴 Apuração ao vivo', make: () => ({ ...newAnuncio(), emoji: '🔴', cor: '#ef4444', banner: { ...newBanner(), tag: 'APURAÇÃO', manchete: 'Apuração ao vivo.', subtitulo: 'Cédula por cédula, no ritmo da vida real.', faixa: 'AO VIVO', tema: '#3b0d0d' }, titulo: 'Apuração ao vivo', corpo: 'Os votos impressos estão sendo **contados agora**. A contagem é lenta e não tem hora para acabar.', blocos: [], botoes: [{ emoji: '📊', rotulo: 'Acompanhar', url: '' }], rodape: 'Resultados parciais não são oficiais.' }) },
  { id: 'resultado', nome: '🏆 Resultado', make: () => ({ ...newAnuncio(), emoji: '🏆', cor: '#22c55e', banner: { ...newBanner(), tag: 'RESULTADO', manchete: 'Presidente eleito.', subtitulo: 'Veja o resultado completo da apuração.', faixa: 'ELEITO', tema: '#0b3a1c' }, titulo: 'A eleição terminou', corpo: 'Acompanhe a **posse** e os primeiros atos do governo.', blocos: [], botoes: [{ emoji: '🏛️', rotulo: 'Diário Oficial', url: '' }], rodape: 'Obrigado a todos que votaram.' }) },
];
export const anuncioProblem = (a: Anuncio): string | null => {
  if (!a.titulo.trim()) return 'Dê um título ao anúncio.';
  if (a.titulo.length > AN_MAX.titulo || a.corpo.length > AN_MAX.corpo) return 'Título ou corpo grandes demais.';
  if (a.blocos.length > AN_MAX.blocos || a.blocos.some((b) => b.texto.length > AN_MAX.blocoTexto)) return 'Blocos grandes demais.';
  if (a.botoes.length > AN_MAX.botoes || a.botoes.some((b) => !b.rotulo.trim() || !/^https:\/\/\S{3,500}$/.test(b.url.trim()))) return 'Cada botão precisa de um nome e de um link https.';
  if (a.banner.modo === 'url' && !/^https:\/\/\S{4,480}$/.test(a.banner.url.trim())) return 'O link da imagem do banner precisa ser https.';
  if (a.banner.modo === 'upload' && !/^data:image\/(png|jpeg|webp|gif);base64,/.test(a.banner.url)) return 'Escolha o arquivo da imagem do banner.';
  if (a.banner.modo === 'upload' && a.banner.url.length > 8_000_000) return 'A imagem enviada é grande demais.';
  if (a.banner.modo === 'gerado' && !a.banner.manchete.trim()) return 'O banner gerado precisa de uma manchete.';
  if (a.banner.fundo && !/^https:\/\/\S{4,400}$/.test(a.banner.fundo.trim())) return 'A imagem de fundo do banner precisa ser https.';
  if (!/^#[0-9a-fA-F]{6}$/.test(a.cor)) return 'Cor da barra inválida.';
  if (a.mention && !/^(@everyone|@here|<@&\d{5,25}>|<@\d{5,25}>)$/.test(a.mention.trim())) return 'Menção inválida (use @everyone, @here ou <@&ID_DO_CARGO>).';
  return null;
};
/** URL do banner gerado (o Discord busca a imagem aqui; precisa do endereço público do site) */
export function bannerUrl(b: BannerCfg, site: string): string {
  if (b.modo === 'url') return b.url.trim();
  if (b.modo === 'nenhum' || b.modo === 'upload' || !site) return '';
  const q = new URLSearchParams({ t: b.tag, p: b.pill, h: b.manchete, s: b.subtitulo, l: b.faixa, i: b.faixaItens.filter(Boolean).join('|'), k: b.credito, c: b.tema });
  if (b.fundo.trim()) q.set('bg', b.fundo.trim());
  return `${site}/api/anuncio-banner?${q.toString()}`;
}
const esc = (s: string) => s.replace(/([\\`|])/g, '\\$1');
export function anuncioPayload(a: Anuncio, site: Site, o: { reais?: boolean; anexo?: string } = {}): DiscordPayload & { components?: unknown[] } {
  const lines: string[] = [`## ${a.emoji ? a.emoji + ' ' : ''}${esc(a.titulo.trim())}`];
  if (a.corpo.trim()) lines.push(a.corpo.trim());
  a.blocos.forEach((b) => { lines.push('', '──────────────────────────', `## ${b.emoji ? b.emoji + ' ' : ''}${esc(b.titulo.trim())}`); if (b.texto.trim()) lines.push(b.texto.trim()); });
  const bt = a.botoes.filter((b) => b.rotulo.trim() && b.url.trim()); if (bt.length && !o.reais) lines.push('', bt.map((b) => `[${b.emoji ? b.emoji + ' ' : ''}${b.rotulo.trim()} ↗](${b.url.trim()})`).join('   ·   '));
  const img = o.anexo ? `attachment://${o.anexo}` : bannerUrl(a.banner, site.url);
  const e: DiscordEmbed = { color: parseInt(a.cor.slice(1), 16), description: lines.join('\n').slice(0, 4000), ...(img ? { image: { url: img } } : {}), ...(a.rodape.trim() ? { footer: { text: a.rodape.trim().slice(0, 200) } } : {}) };
  const m = a.mention.trim();
  return { username: `${site.orgName}`.slice(0, 80), ...(site.brasao ? { avatar_url: site.brasao } : {}), ...(m ? { content: m } : {}), allowed_mentions: { parse: m === '@everyone' || m === '@here' ? ['everyone'] : m.startsWith('<@&') ? ['roles'] : m.startsWith('<@') ? ['users'] : [] }, embeds: [e], ...(o.reais && bt.length ? { components: [{ type: 1, components: bt.slice(0, 5).map((b) => ({ type: 2, style: 5, label: b.rotulo.trim().slice(0, 80), url: b.url.trim(), ...(b.emoji && /^\p{Extended_Pictographic}/u.test(b.emoji) ? { emoji: { name: b.emoji.slice(0, 8) } } : {}) })) }] } : {}) };
}
