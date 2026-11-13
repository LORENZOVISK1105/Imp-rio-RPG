import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getDatabase } from 'firebase/database';

/**
 * Firebase do projeto. Tudo vem do .env.local (veja .env.local.example). Os padrões abaixo são só um apoio para quem reaproveita
 * o projeto "votos-7a479": o ideal é criar um projeto NOVO só para este site (as regras do banco são outras).
 */
const env = (v: string | undefined, d: string) => (v && v.trim() ? v.trim() : d);
const projectId = env(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, 'votos-7a479');
export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: env(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, `${projectId}.firebaseapp.com`),
  databaseURL: env(process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL, `https://${projectId}-default-rtdb.firebaseio.com`),
  projectId,
  storageBucket: env(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET, `${projectId}.appspot.com`),
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const db = getDatabase(app);
// Auth só existe no navegador: evita erro de prerender quando o build roda sem as variáveis de ambiente.
export const auth: Auth = typeof window === 'undefined' ? (null as unknown as Auth) : getAuth(app);
export const ELECTION_ID = env(process.env.NEXT_PUBLIC_ELECTION_ID, 'eleicao-impressa');
