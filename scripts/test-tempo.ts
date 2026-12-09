import { alinharAoTick, efetivoEm, proximoTickBRT, relogio, H, DIA } from '../lib/tempo';
let ok = true; const t = (m: string, v: boolean) => { console.log(v ? 'OK  ' : 'FALHA', m); if (!v) ok = false; };
const start = Date.UTC(2026, 11, 7, 11, 0); // 08:00 BRT
t('08:00 BRT = 11:00 UTC', alinharAoTick(Date.UTC(2026, 11, 7, 9, 30)) === start);
t('próximo tick depois das 08:00 é o do dia seguinte', proximoTickBRT(start) === start + DIA);
const cfg = { startAt: start, monthMs: 7 * DIA };
let r = relogio(cfg, start + 1000); t('começa no mês 1, dia 1 de 7', r.mes === 1 && r.dia === 1 && r.diasNoMes === 7);
r = relogio(cfg, start + 3 * DIA + 5 * H); t('dia 4 de 7', r.dia === 4 && r.mes === 1 && Math.abs(r.progMes - (3 + 5 / 24) / 7) < 1e-9);
r = relogio(cfg, start + 7 * DIA); t('vira o mês: mês 2, dia 1', r.mes === 2 && r.dia === 1 && r.mesNome === 'Fevereiro');
r = relogio(cfg, start + 6 * DIA + 23 * H); t('último dia do mês', r.ultimoDiaDoMes && r.faltaTick === H);
r = relogio({ ...cfg, mesInicial: 11, anoInicial: 2026 }, start + 7 * DIA); t('dezembro → janeiro do ano seguinte', r.mesNome === 'Janeiro' && r.ano === 2027);
t('ação vale no próximo tick', efetivoEm(cfg, start + 2 * H) === start + DIA);
console.log(ok ? 'OK' : 'FALHOU'); process.exit(ok ? 0 : 1);
