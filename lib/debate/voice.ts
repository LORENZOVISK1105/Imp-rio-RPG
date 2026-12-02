'use client';
import { off, onChildAdded, onValue, ref, remove, set, type Unsubscribe } from 'firebase/database';
import { db } from '../firebase';

/**
 * VOZ DO DEBATE (WebRTC, sem servidor de mídia). Só QUEM ESTÁ COM A VEZ transmite áudio: o orador abre o microfone e cada ouvinte (plateia e outros candidatos) liga-se a ele.
 * Sinalização pelo Realtime Database em `elections/<eid>/rtc/<debate>/<orador>/<ouvinte>/{ask,offer,answer,iceS/*,iceL/*}` (regras: cada lado só escreve a própria parte).
 * Funciona com STUN público; em redes com NAT restritivo configure um TURN (NEXT_PUBLIC_TURN_URL / _USER / _CRED). Sem microfone ou sem WebRTC, o debate segue por LEGENDAS ao vivo.
 */
const ice = (): RTCConfiguration => ({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, ...(process.env.NEXT_PUBLIC_TURN_URL ? [{ urls: process.env.NEXT_PUBLIC_TURN_URL, username: process.env.NEXT_PUBLIC_TURN_USER, credential: process.env.NEXT_PUBLIC_TURN_CRED }] : [])] });
export const voiceSupported = () => typeof window !== 'undefined' && !!window.RTCPeerConnection && !!navigator.mediaDevices?.getUserMedia;
const nivelDe = (stream: MediaStream, cb: (n: number) => void) => { try { const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext, ctx = new AC(), src = ctx.createMediaStreamSource(stream), an = ctx.createAnalyser(); an.fftSize = 256; src.connect(an); const buf = new Uint8Array(an.frequencyBinCount); let raf = 0; const f = () => { an.getByteFrequencyData(buf); let s = 0; for (const v of buf) s += v; cb(Math.min(1, s / buf.length / 90)); raf = requestAnimationFrame(f); }; f(); return () => { cancelAnimationFrame(raf); void ctx.close().catch(() => undefined); }; } catch { return () => undefined; } };

export class Voz {
  private subs: Unsubscribe[] = []; private pcs = new Map<string, RTCPeerConnection>(); private stream: MediaStream | null = null; private stopNivel: (() => void) | null = null; private ouvindo: string | null = null;
  constructor(private eid: string, private did: string, private me: string) {}
  private p(...k: string[]) { return `elections/${this.eid}/rtc/${this.did}/${k.join('/')}`; }
  /** ORADOR: abre o microfone e atende quem pedir para ouvir */
  async falar(onNivel: (n: number) => void, mudo = false): Promise<boolean> {
    if (!voiceSupported()) return false; await this.parar();
    try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false }); } catch { return false; }
    this.stream.getAudioTracks().forEach((t) => (t.enabled = !mudo)); this.stopNivel = nivelDe(this.stream, onNivel);
    const q = ref(db, this.p(this.me)); this.subs.push(onChildAdded(q, (s) => { const lis = s.key!; if (lis && !this.pcs.has(lis)) void this.atender(lis); })); this.subs.push(() => off(q));
    return true;
  }
  setMudo(mudo: boolean) { this.stream?.getAudioTracks().forEach((t) => (t.enabled = !mudo)); }
  private async atender(lis: string) {
    const pc = new RTCPeerConnection(ice()); this.pcs.set(lis, pc); this.stream?.getTracks().forEach((t) => pc.addTrack(t, this.stream!));
    let n = 0; pc.onicecandidate = (e) => { if (e.candidate) void set(ref(db, this.p(this.me, lis, 'iceS', String(n++))), JSON.stringify(e.candidate)); };
    pc.onconnectionstatechange = () => { if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) { pc.close(); this.pcs.delete(lis); } };
    await pc.setLocalDescription(await pc.createOffer()); await set(ref(db, this.p(this.me, lis, 'offer')), JSON.stringify(pc.localDescription));
    this.subs.push(onValue(ref(db, this.p(this.me, lis, 'answer')), async (s) => { const a = s.val(); if (a && !pc.currentRemoteDescription) { try { await pc.setRemoteDescription(JSON.parse(a)); } catch { /* resposta antiga */ } } }));
    this.subs.push(onChildAdded(ref(db, this.p(this.me, lis, 'iceL')), (s) => { try { void pc.addIceCandidate(JSON.parse(s.val())); } catch { /* candidato inválido */ } }));
  }
  /** OUVINTE: liga-se ao orador da vez e entrega o áudio ao elemento `<audio>` */
  async ouvir(orador: string, audio: HTMLAudioElement, onNivel: (n: number) => void) {
    if (!voiceSupported() || orador === this.me || this.ouvindo === orador) return; await this.pararOuvir(); this.ouvindo = orador;
    const pc = new RTCPeerConnection(ice()); this.pcs.set(orador, pc); let n = 0;
    pc.ontrack = (e) => { audio.srcObject = e.streams[0]; void audio.play().catch(() => undefined); this.stopNivel?.(); this.stopNivel = nivelDe(e.streams[0], onNivel); };
    pc.onicecandidate = (e) => { if (e.candidate) void set(ref(db, this.p(orador, this.me, 'iceL', String(n++))), JSON.stringify(e.candidate)); };
    this.subs.push(onValue(ref(db, this.p(orador, this.me, 'offer')), async (s) => { const o = s.val(); if (!o || pc.currentRemoteDescription) return; try { await pc.setRemoteDescription(JSON.parse(o)); await pc.setLocalDescription(await pc.createAnswer()); await set(ref(db, this.p(orador, this.me, 'answer')), JSON.stringify(pc.localDescription)); } catch { /* oferta velha */ } }));
    this.subs.push(onChildAdded(ref(db, this.p(orador, this.me, 'iceS')), (s) => { try { void pc.addIceCandidate(JSON.parse(s.val())); } catch { /* candidato inválido */ } }));
    await remove(ref(db, this.p(orador, this.me))).catch(() => undefined); await set(ref(db, this.p(orador, this.me, 'ask')), Date.now());
  }
  async pararOuvir() { const o = this.ouvindo; this.ouvindo = null; if (o) { this.pcs.get(o)?.close(); this.pcs.delete(o); await remove(ref(db, this.p(o, this.me))).catch(() => undefined); } this.subs.forEach((u) => u()); this.subs = []; this.stopNivel?.(); this.stopNivel = null; }
  async parar() { this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.pcs.forEach((pc) => pc.close()); this.pcs.clear(); this.subs.forEach((u) => u()); this.subs = []; this.stopNivel?.(); this.stopNivel = null; this.ouvindo = null; await remove(ref(db, this.p(this.me))).catch(() => undefined); }
}
