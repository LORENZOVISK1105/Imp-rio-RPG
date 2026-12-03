'use client';
import { onValue, ref, update } from 'firebase/database';
import { useEffect, useState } from 'react';
import { db } from './firebase';
import { UFS, type UF } from './states';

/**
 * PERFIL do jogador (profiles/{uid}). É a identidade dele no site: nome, foto, estado, bio. Na hora de se candidatar, nome e foto vêm daqui.
 * A foto é enviada do aparelho, recortada em quadrado e reduzida no próprio navegador (nada de Storage): `photo` (480 px) para o perfil e
 * o Gabinete, `thumb` (160 px) para a lista de candidatos e a apuração.
 */
export interface Profile { uid: string; name: string; handle: string; bio: string; photo: string; thumb: string; uf: UF | ''; city: string; at: number }
export const slugHandle = (s: string) => '@' + (s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24) || 'eleitor');
export const emptyProfile = (u: { uid: string; displayName?: string | null; photoURL?: string | null }): Profile => ({ uid: u.uid, name: u.displayName ?? '', handle: slugHandle(u.displayName ?? 'eleitor'), bio: '', photo: u.photoURL ?? '', thumb: u.photoURL ?? '', uf: '', city: '', at: 0 });
/** o perfil está completo o bastante para disputar? (nome, foto e estado) */
export const profileProblem = (p: Partial<Profile> | null | undefined): string | null => {
  if (!p?.name || p.name.trim().length < 3) return 'Preencha o seu nome (mínimo de 3 letras).';
  if (!p.photo) return 'Envie uma foto no seu perfil.';
  if (!p.uf) return 'Escolha o seu estado no perfil.';
  return null;
};

export function useProfile(uid: string | undefined) {
  // o perfil só vale para o uid que o carregou: enquanto o do uid atual não chega, devolve undefined (carregando) e NUNCA um "null" velho
  // (um null velho fazia o Shell mandar o eleitor para /perfil toda vez que ele recarregava a página).
  const [st, setSt] = useState<{ uid: string | undefined; p: Profile | null }>({ uid: undefined, p: null });
  useEffect(() => {
    if (!uid) { setSt({ uid: undefined, p: null }); return; }
    return onValue(ref(db, `profiles/${uid}`), (s) => setSt({ uid, p: s.exists() ? ({ ...emptyProfile({ uid }), ...(s.val() as Partial<Profile>), uid } as Profile) : null }), () => setSt({ uid, p: null }));
  }, [uid]);
  if (!uid) return null;
  return st.uid === uid ? st.p : undefined;
}
/** Todos os perfis (sem as fotos grandes não dá para listar só parte no Realtime Database, então só o admin usa isto — e só com poucos jogadores). */
export function useProfiles(enabled = true) {
  const [p, setP] = useState<Record<string, Profile>>({});
  useEffect(() => { if (!enabled) return; return onValue(ref(db, 'profiles'), (s) => { const v = (s.val() ?? {}) as Record<string, Partial<Profile>>; setP(Object.fromEntries(Object.entries(v).map(([uid, x]) => [uid, { ...emptyProfile({ uid }), ...x, uid } as Profile]))); }, () => undefined); }, [enabled]);
  return p;
}
const clean = (p: Profile): Profile => ({
  uid: p.uid, name: p.name.trim().replace(/\s+/g, ' ').slice(0, 60), handle: slugHandle(p.handle || p.name).slice(0, 25), bio: p.bio.trim().slice(0, 280),
  photo: /^(data:image\/jpeg;base64,|https:\/\/)/.test(p.photo) ? p.photo.slice(0, 90_000) : '', thumb: /^(data:image\/jpeg;base64,|https:\/\/)/.test(p.thumb) ? p.thumb.slice(0, 20_000) : '',
  uf: (UFS as string[]).includes(p.uf) ? p.uf : '', city: p.city.trim().slice(0, 40), at: Date.now(),
});
/** grava o perfil e o "diretório" público (nome/apelido/estado, sem fotos: é daqui que o Gabinete escolhe quem nomear) num único update */
export const saveProfile = (p: Profile) => { const c = clean(p); return update(ref(db), { [`profiles/${p.uid}`]: c, [`directory/${p.uid}`]: { name: c.name, handle: c.handle, uf: c.uf } }); };

/** Recorta no centro (quadrado) e reduz: devolve a foto de perfil e a miniatura, ambas JPEG em data URL. */
export async function photoFromFile(file: File): Promise<{ photo: string; thumb: string }> {
  if (!/^image\//.test(file.type)) throw new Error('Escolha um arquivo de imagem (JPG, PNG, WEBP).');
  if (file.size > 12 * 1024 * 1024) throw new Error('A imagem é grande demais (máximo 12 MB).');
  const bmp = await createImageBitmap(file), side = Math.min(bmp.width, bmp.height), sx = (bmp.width - side) / 2, sy = (bmp.height - side) / 2;
  const draw = (size: number, q: number) => {
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); if (!g) throw new Error('Seu navegador não conseguiu processar a imagem.');
    g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, sx, sy, side, side, 0, 0, size, size);
    return c.toDataURL('image/jpeg', q);
  };
  let photo = draw(480, 0.82); if (photo.length > 85_000) photo = draw(400, 0.7);
  return { photo, thumb: draw(160, 0.78) };
}
