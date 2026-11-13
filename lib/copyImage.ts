import { toBlob } from 'html-to-image';

/** Gera o PNG de um cartão (2× para ficar nítido no Discord). Fotos de candidatos de outros sites podem bloquear: nesse caso, as iniciais entram no lugar. */
async function render(node: HTMLElement) {
  const opts = { pixelRatio: 2, backgroundColor: '#ffffff', cacheBust: true, skipFonts: false };
  try { return await toBlob(node, opts); } catch { return await toBlob(node, { ...opts, filter: (n) => !(n instanceof HTMLImageElement && n.dataset.external === '1') }); }
}
/** Copia a imagem para a área de transferência: é só colar (Ctrl+V) no Discord. Se o navegador não permitir, baixa o arquivo. */
export async function copyNodeAsImage(node: HTMLElement, filename: string): Promise<'copiada' | 'baixada'> {
  const blob = await render(node);
  if (!blob) throw new Error('Não foi possível gerar a imagem.');
  try {
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') throw new Error('sem suporte');
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); return 'copiada';
  } catch { download(blob, filename); return 'baixada'; }
}
export async function downloadNode(node: HTMLElement, filename: string) { const b = await render(node); if (b) download(b, filename); }
function download(blob: Blob, filename: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
