'use client';
import { useAuth } from '@/lib/auth';
import { ELECTION_ID } from '@/lib/firebase';
import { useApuracao } from '@/lib/store';
import { refazerAgora, tentarCongelar, useFreezeStatus } from '@/lib/useAutoFreeze';

/** Faixa de diagnóstico: mostra por que a apuração ainda não começou (nunca mais “0% em silêncio”) e avisa se o plano não bate com as cédulas. */
export function FreezeBanner() {
  const { role } = useAuth(), { meta, planData, phase, testing } = useApuracao(), st = useFreezeStatus();
  const esperando = !testing && !!meta && !planData && (phase === 'counting' || phase === 'finished'), admin = role === 'admin';
  if (st.verify && !st.verify.votos && planData) return (
    <div role="alert" style={{ background: '#7f1d1d', color: '#fff', padding: '10px 14px', fontSize: 14, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
      <b>⚠️ O plano da apuração não bate com as cédulas do banco.</b>{admin ? <button className="botao botao--pequeno" onClick={() => { if (confirm('Apagar o plano e refazer a conta a partir das cédulas? A contagem recomeça do zero.')) void refazerAgora(ELECTION_ID); }}>Refazer plano agora</button> : <span>Avise a administração.</span>}
    </div>);
  if (!esperando) return null;
  return (
    <div role="status" aria-live="polite" style={{ background: st.state === 'fail' ? '#78350f' : '#1e3a8a', color: '#fff', padding: '10px 14px', fontSize: 14, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
      <b>{st.state === 'fail' ? '⏳ A apuração ainda não começou.' : '⏳ Preparando a apuração…'}</b>
      <span>{st.state === 'fail' ? (admin ? st.error : 'Estamos tentando de novo automaticamente.') : 'Contando as cédulas e montando o plano.'}{st.tries > 0 ? ` (tentativa ${st.tries + 1})` : ''}</span>
      {admin && <button className="botao botao--pequeno" disabled={st.state === 'running'} onClick={() => void tentarCongelar(ELECTION_ID)}>Congelar agora</button>}
    </div>);
}
