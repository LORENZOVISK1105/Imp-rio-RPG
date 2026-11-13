import { act, fireEvent, render, screen } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Celebration } from '@/components/urna/Celebration';
import { Envelope } from '@/components/urna/Envelope';
import { BallotPage } from '@/components/urna/BallotPage';
import { Scanner } from '@/components/urna/Scanner';
import { markedOf, type Race, type Stroke } from '@/components/urna/types';

const plays: string[] = [];
beforeEach(() => {
  vi.useFakeTimers(); plays.length = 0;
  class A { src: string; volume = 1; constructor(s: string) { this.src = s; } play() { plays.push(this.src); return Promise.resolve(); } pause() { /* */ } }
  vi.stubGlobal('Audio', A);
  // jsdom não tem coordenadas em PointerEvent: um MouseEvent com pointerId serve (refeito a cada teste porque o afterEach desfaz os stubs)
  vi.stubGlobal('PointerEvent', class extends MouseEvent { pointerId: number; constructor(t: string, i: PointerEventInit = {}) { super(t, i); this.pointerId = i.pointerId ?? 1; } });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

/** um pai que re-renderiza a cada 200 ms com uma função NOVA toda vez — igual ao relógio da tela do site, que causou os dois bugs */
const Ticker = ({ children }: { children: (n: number) => React.ReactNode }) => { const [n, setN] = useState(0); useEffect(() => { const t = setInterval(() => setN((x) => x + 1), 200); return () => clearInterval(t); }, []); return <>{children(n)}</>; };

describe('Envelope (dobra e ensacar)', () => {
  it('anda por todos os passos mesmo com o pai re-renderizando, e lacra UMA vez', () => {
    const sealed = vi.fn();
    render(<Ticker>{() => <Envelope onSealed={() => sealed()} />}</Ticker>);
    expect(screen.getByText('Estendendo a cédula…')).toBeTruthy();
    act(() => { vi.advanceTimersByTime(1000); }); expect(screen.getByText('Primeira dobra…')).toBeTruthy();
    act(() => { vi.advanceTimersByTime(1100); }); expect(screen.getByText('Segunda dobra…')).toBeTruthy();
    act(() => { vi.advanceTimersByTime(1100); }); expect(screen.getByText('Deslizando para dentro do envelope…')).toBeTruthy();
    act(() => { vi.advanceTimersByTime(1200); }); expect(screen.getByText('Fechando a aba…')).toBeTruthy();
    act(() => { vi.advanceTimersByTime(1500); }); expect(screen.getByText('Lacrado. O voto é secreto.')).toBeTruthy();
    expect(sealed).toHaveBeenCalledTimes(1);
  });
});

describe('Celebration (I VOTED)', () => {
  it('toca o áudio da urna UMA vez, mesmo com o pai re-renderizando', () => {
    render(<Ticker>{() => <Celebration name="Lorenzo" onClose={() => undefined} />}</Ticker>);
    act(() => { vi.advanceTimersByTime(7000); });
    expect(plays).toEqual(['/sounds/confirma-urna.mp3']);
  });
});

const cands = [1, 2, 3].map((i) => ({ id: `c${i}`, name: `Candidato ${i}`, number: `1${i}`, party: 'P', color: '#123456' }));
const race: Race = { key: 'presidente', office: 'presidente', title: 'Presidente', seats: 1, cands };
describe('Cédula (marcar X)', () => {
  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'offsetTop', { configurable: true, get() { return Array.from((this as HTMLElement).parentElement?.children ?? []).indexOf(this as HTMLElement) * 50; } });
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get() { return 50; } });
  });
  it('desenhar um X com o mouse sobre a linha do candidato marca o voto; sobre dois = marca dupla', () => {
    let strokes: Stroke[] = []; const id = { n: 1 };
    const view = () => <BallotPage race={race} strokes={strokes} nextId={() => id.n++} onStroke={(s) => { strokes = [...strokes, s]; r.rerender(view()); }} onUndo={() => undefined} onClear={() => undefined} pageLabel="1/1" header="Eleição" />;
    const r = render(view()); const svg = document.querySelector('svg[aria-label^="Área"]') as SVGElement;
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, right: 400, bottom: 150, width: 400, height: 150, x: 0, y: 0, toJSON() { return {}; } });
    (svg as unknown as { setPointerCapture: () => void }).setPointerCapture = () => undefined;
    const draw = (pts: [number, number][]) => { fireEvent.pointerDown(svg, { clientX: pts[0][0], clientY: pts[0][1], pointerId: 1 }); pts.slice(1).forEach((p) => fireEvent.pointerMove(svg, { clientX: p[0], clientY: p[1], pointerId: 1 })); fireEvent.pointerUp(svg, { pointerId: 1 }); };
    draw([[10, 60], [20, 70], [30, 80], [40, 90]]); // 1º traço do X na linha do candidato 2 (y 50..100)
    expect(strokes.length).toBe(1);
    draw([[40, 60], [30, 70], [20, 80], [10, 90]]); // 2º traço
    expect(markedOf(race, strokes)).toEqual(['c2']);
    draw([[10, 10], [20, 20], [30, 30], [40, 40], [50, 45]]); // traço comprido na linha do candidato 1
    draw([[10, 12], [22, 24], [34, 36], [46, 40], [60, 45]]);
    expect(markedOf(race, strokes).length).toBe(2); // marca dupla
  });
  it('o botão ✕ (teclado) marca um X inteiro', () => {
    let strokes: Stroke[] = []; const id = { n: 1 };
    const view = () => <BallotPage race={race} strokes={strokes} nextId={() => id.n++} onStroke={(s) => { strokes = [...strokes, s]; r.rerender(view()); }} onUndo={() => undefined} onClear={() => undefined} pageLabel="1/1" header="Eleição" />;
    const r = render(view()); fireEvent.click(screen.getByLabelText('Marcar X em Candidato 3'));
    expect(markedOf(race, strokes)).toEqual(['c3']);
  });
});

describe('Scanner', () => {
  it('lê, aceita e deposita UMA vez quando a cédula está ok', async () => {
    const onAccept = vi.fn(async () => undefined);
    render(<Scanner evaluate={() => ({ kind: 'ok', races: [] })} onAccept={onAccept} onFix={() => undefined} onSpoil={() => undefined} spoilLeft={2} />);
    fireEvent.click(screen.getByText('Prefiro não arrastar: inserir a cédula'));
    await act(async () => { await vi.advanceTimersByTimeAsync(6000); });
    expect(onAccept).toHaveBeenCalledTimes(1);
  });
  it('marca dupla: cospe a cédula e NÃO deposita', async () => {
    const onAccept = vi.fn(async () => undefined);
    render(<Scanner evaluate={() => ({ kind: 'over', races: ['Presidente'] })} onAccept={onAccept} onFix={() => undefined} onSpoil={() => undefined} spoilLeft={2} />);
    fireEvent.click(screen.getByText('Prefiro não arrastar: inserir a cédula'));
    await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
    expect(screen.getByText('MARCA DUPLA')).toBeTruthy(); expect(onAccept).not.toHaveBeenCalled();
  });
});
