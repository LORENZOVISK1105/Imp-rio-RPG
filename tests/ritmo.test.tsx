import { act, cleanup, render, screen } from '@testing-library/react';
import { useState, useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Ritmo } from '@/components/jogo/kit';

afterEach(() => { cleanup(); vi.useRealTimers(); });
/** O pai re-renderiza todo segundo e passa um onDone NOVO a cada vez (como a tela de Trabalho): o jogo NÃO pode reiniciar. */
function Pai({ fim }: { fim: (s: number) => void }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t); }, []);
  return <Ritmo beats={4} duracao={6} semente={3} onDone={(s) => fim(s)} />;
}
describe('Ritmo (minigame do palestrante)', () => {
  it('não reinicia quando o pai re-renderiza com onDone novo', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    const fim = vi.fn();
    render(<Pai fim={fim} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(2500); });
    expect(screen.queryByText('Prepare-se…')).toBeNull(); // se reiniciasse a cada 500 ms, ficaria eternamente em “Prepare-se…”
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(fim).toHaveBeenCalledTimes(1);
  });
});
