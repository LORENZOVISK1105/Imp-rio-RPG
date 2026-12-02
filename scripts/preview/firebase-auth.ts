const user = { uid: 'me', displayName: 'Lorenzo Toebe', email: 'l@x.com', photoURL: '', emailVerified: true, isAnonymous: false, providerData: [{ providerId: 'google.com' }], getIdToken: async () => 'token' };
const auth = { currentUser: user };
export const getAuth = () => auth;
export const onAuthStateChanged = (_a: unknown, cb: (u: unknown) => void) => { const t = setTimeout(() => cb(user), 30); return () => clearTimeout(t); };
export const signOut = async () => undefined; export const signInWithPopup = async () => undefined; export const signInWithEmailAndPassword = async () => undefined; export const createUserWithEmailAndPassword = async () => undefined;
export const sendEmailVerification = async () => undefined; export const sendPasswordResetEmail = async () => undefined; export const updateProfile = async () => undefined; export class GoogleAuthProvider {}
