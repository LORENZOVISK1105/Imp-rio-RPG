/** afasta rótulos vizinhos (o gráfico usa para os % no fim das linhas não se sobreporem) */
export function relaxY(targets: number[], gap: number): number[] {
  const order = targets.map((y, i) => [y, i] as const).sort((a, b) => a[0] - b[0]), out = new Array<number>(targets.length);
  let prev = -Infinity; for (const [y, i] of order) { prev = Math.max(y, prev + gap); out[i] = prev; }
  const shift = (targets.reduce((a, b) => a + b, 0) - out.reduce((a, b) => a + b, 0)) / Math.max(1, targets.length);
  return out.map((y) => y + shift);
}
