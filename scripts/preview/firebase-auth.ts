// Harness de PREVIEW: o “usuário” vem de localStorage['pv:uid'] (me = admin, pres = presidente eleito, gov1 / sen1 / sen2 / dep1 = eleitos, cid1 = cidadão).
const NAMES: Record<string, string> = { me: 'Lorenzo Toebe', pres: 'Helena Prado', gov1: 'Ricardo Mota', sen1: 'Camila Nogueira', sen2: 'Paulo Barros', dep1: 'Beatriz Amaral', cid1: 'Caio Veloso' };
const uid = (typeof localStorage !== 'undefined' && localStorage.getItem('pv:uid')) || 'me';
const user = { uid, displayName: NAMES[uid] ?? uid, email: `${uid}@x.com`, photoURL: '', emailVerified: true, isAnonymous: false, providerData: [{ providerId: 'google.com' }], getIdToken: async () => 'token' };
const auth = { currentUser: user };
export const getAuth = () => auth;
// o login só “acontece” depois que os dados de exemplo entraram no banco em memória
const ready = typeof window === 'undefined' ? Promise.resolve() : import('./seed').then((m) => m.seed());
export const onAuthStateChanged = (_a: unknown, cb: (u: unknown) => void) => { let off = false; void ready.then(() => { if (!off) cb(user); }); return () => { off = true; }; };
export const signOut = async () => undefined; export const signInWithPopup = async () => undefined; export const signInWithEmailAndPassword = async () => undefined; export const createUserWithEmailAndPassword = async () => undefined;
export const sendEmailVerification = async () => undefined; export const sendPasswordResetEmail = async () => undefined; export const updateProfile = async () => undefined; export class GoogleAuthProvider {}
