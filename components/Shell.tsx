'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useAuth } from '@/lib/auth';
import { ELECTION_ID } from '@/lib/firebase';
import { useProfile } from '@/lib/profile';
import { useApuracao } from '@/lib/store';
import { useGovStore } from '@/lib/govData';
import { useAutoDiscord } from '@/lib/useAutoDiscord';
import { useAutoFreeze } from '@/lib/useAutoFreeze';
import { useAutoMotor } from '@/lib/useAutoMotor';
import { LegadoFrame } from './legado/LegadoFrame';
import { LoginScreen, VerifyScreen } from './LoginScreen';
import { LiveBanner } from './LiveBanner';
import { FreezeBanner } from './FreezeBanner';
import { EcoRuntime } from './eco/Runtime';
import { Logo } from './ui';

const Splash = ({ text }: { text: string }) => <div className="stage grid min-h-screen place-items-center"><div className="text-center"><Logo size={88} className="mx-auto animate-pulse" /><p className="mt-4 font-mono text-xs text-slate-400">{text}</p></div></div>;

/** Casca do site: login → confirmação de e-mail → perfil (primeiro acesso) → casca do Legado com o menu. UMA conexão com o banco para o app inteiro. */
export function Shell({ children }: { children: ReactNode }) {
  const { user, role, loading, needsVerification, logout } = useAuth();
  const path = usePathname(), router = useRouter(), profile = useProfile(user?.uid);
  const { meta, testing, stopTest, tv } = useApuracao();
  useEffect(() => { if (user && !needsVerification) return useApuracao.getState().connect(ELECTION_ID); }, [user, needsVerification]);
  useEffect(() => { if (user && !needsVerification) return useGovStore.getState().connect(ELECTION_ID); }, [user, needsVerification]);
  useAutoFreeze(ELECTION_ID);
  useAutoDiscord(ELECTION_ID);
  useAutoMotor(ELECTION_ID, role === 'admin');
  useEffect(() => { if (!path.startsWith('/apuracao')) useApuracao.getState().setTv(false); }, [path]);
  useEffect(() => { document.title = `${meta?.title?.trim() || 'Eleição'} · Voto impresso`; }, [meta?.title]);
  useEffect(() => { if (role && path.startsWith('/admin') && role !== 'admin') router.replace('/eleicoes'); }, [role, path, router]);
  useEffect(() => { if (role && profile === null && path !== '/perfil') router.replace('/perfil'); }, [role, profile, path, router]); // primeiro acesso: monte o perfil
  useEffect(() => { if (role && path === '/') router.replace('/eleicoes'); }, [role, path, router]);

  if (loading) return <Splash text="Carregando…" />;
  if (!user) return <LoginScreen />;
  if (needsVerification) return <VerifyScreen />;
  if (!role || profile === undefined) return <Splash text="Carregando seu perfil…" />;
  const name = profile?.name || user.displayName || user.email || 'Eleitor', photo = profile?.thumb || profile?.photo || user.photoURL;
  return <LegadoFrame path={path} uid={user.uid} name={name} photo={photo} role={role} logout={logout} testing={testing} stopTest={stopTest} tv={tv && path.startsWith('/apuracao')} exitTv={() => useApuracao.getState().setTv(false)}><FreezeBanner />{children}<LiveBanner /><EcoRuntime /></LegadoFrame>;
}
