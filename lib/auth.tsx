'use client';
import {
  createUserWithEmailAndPassword, GoogleAuthProvider, onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, signOut, updateProfile, type User,
} from 'firebase/auth';
import { get, ref } from 'firebase/database';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { registerUser } from './actions';
import { auth, db } from './firebase';

export type Role = 'admin' | 'eleitor';
interface AuthCtx {
  user: User | null; role: Role | null; loading: boolean;
  /** conta de e-mail/senha que ainda não confirmou o e-mail (Google já vem confirmado) */
  needsVerification: boolean;
  loginGoogle: () => Promise<void>; loginEmail: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>; resetPassword: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>; refreshUser: () => Promise<void>; logout: () => Promise<void>;
}
const Ctx = createContext<AuthCtx | null>(null);

/** Traduz os códigos do Firebase para frases que o eleitor entende. */
export function authMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  const map: Record<string, string> = {
    'auth/invalid-credential': 'E-mail ou senha incorretos.', 'auth/wrong-password': 'Senha incorreta.', 'auth/user-not-found': 'Não encontramos uma conta com esse e-mail.',
    'auth/email-already-in-use': 'Já existe uma conta com esse e-mail. Entre ou use “Esqueci minha senha”.', 'auth/weak-password': 'Escolha uma senha mais forte (mínimo de 6 caracteres).',
    'auth/invalid-email': 'Esse e-mail não parece válido.', 'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos e tente de novo.',
    'auth/network-request-failed': 'Sem conexão com a internet. Tente novamente.', 'auth/popup-closed-by-user': 'A janela do Google foi fechada antes de terminar.', 'auth/cancelled-popup-request': 'Login cancelado.',
    'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Libere pop-ups para este site.', 'auth/operation-not-allowed': 'Este tipo de login ainda não foi ativado no Firebase (Authentication → Método de login).',
    'auth/missing-password': 'Digite a senha.', 'auth/missing-email': 'Digite o e-mail.', 'auth/user-disabled': 'Esta conta foi desativada.',
  };
  return map[code] ?? 'Não foi possível concluir. Tente de novo.';
}

/**
 * RBAC: o papel NÃO vem do cliente. Ele é lido de /admins/{uid} (só você escreve ali, pelo console do Firebase).
 * Quem não está na lista é "eleitor". A UI esconde telas por papel, mas quem realmente tranca tudo são as rules do banco.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null), [role, setRole] = useState<Role | null>(null), [loading, setLoading] = useState(true), [tick, setTick] = useState(0);
  useEffect(() => onAuthStateChanged(auth, async (u) => {
    setLoading(true);
    if (u?.isAnonymous) { await signOut(auth); return; } // sobra de versões antigas: exige conta de verdade
    setUser(u);
    if (!u) setRole(null);
    else {
      const verified = u.emailVerified || u.providerData.every((p) => p.providerId !== 'password');
      if (verified) { registerUser(u).catch(() => undefined); try { setRole((await get(ref(db, `admins/${u.uid}`))).exists() ? 'admin' : 'eleitor'); } catch { setRole('eleitor'); } }
      else setRole(null);
    }
    setLoading(false);
  }), [tick]);
  const value = useMemo<AuthCtx>(() => ({
    user, role, loading, needsVerification: !!user && !user.emailVerified && user.providerData.some((p) => p.providerId === 'password'),
    loginGoogle: async () => { await signInWithPopup(auth, new GoogleAuthProvider()); },
    loginEmail: async (email, password) => { await signInWithEmailAndPassword(auth, email.trim(), password); },
    signUp: async (name, email, password) => {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: name.trim() });
      await sendEmailVerification(cred.user);
    },
    resetPassword: async (email) => { await sendPasswordResetEmail(auth, email.trim()); },
    resendVerification: async () => { if (auth.currentUser) await sendEmailVerification(auth.currentUser); },
    refreshUser: async () => { if (auth.currentUser) { await auth.currentUser.reload(); await auth.currentUser.getIdToken(true); setTick((n) => n + 1); } },
    logout: () => signOut(auth),
  }), [user, role, loading]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useAuth = () => { const c = useContext(Ctx); if (!c) throw new Error('useAuth fora do AuthProvider'); return c; };
