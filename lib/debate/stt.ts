'use client';
/** RECONHECIMENTO DE FALA (Web Speech API, pt-BR) — transforma o que o candidato diz em texto para o motor avaliar e para as legendas. Chrome/Edge/Safari; sem suporte, o debate usa o modo texto. */
interface SR extends EventTarget { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null }
const Ctor = (): (new () => SR) | null => { if (typeof window === 'undefined') return null; const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }; return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null; };
export const sttSuportado = () => !!Ctor();
export class Transcritor {
  private r: SR | null = null; private ativo = false; private final = ''; private parcial = '';
  constructor(private onTexto: (final: string, parcial: string) => void, private onErro?: (e: string) => void) {}
  iniciar(): boolean { const C = Ctor(); if (!C) return false; this.final = ''; this.parcial = ''; this.ativo = true; const r = (this.r = new C()); r.lang = 'pt-BR'; r.continuous = true; r.interimResults = true;
    r.onresult = (e) => { let par = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) this.final += `${t} `; else par += t; } this.parcial = par; this.onTexto(this.final.trim(), par); };
    r.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { this.ativo = false; this.onErro?.('Permissão do microfone negada.'); } };
    r.onend = () => { if (this.ativo) { try { r.start(); } catch { /* já iniciado */ } } };
    try { r.start(); return true; } catch { return false; } }
  /** texto final acumulado (inclui o que ainda estava em andamento) */
  parar(): string { this.ativo = false; try { this.r?.stop(); } catch { /* nada */ } const t = `${this.final} ${this.parcial}`.trim(); this.r = null; return t; }
  texto() { return `${this.final} ${this.parcial}`.trim(); }
}
