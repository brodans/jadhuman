import {
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  type User,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot, type DocumentData } from 'firebase/firestore';
import { auth, db } from './firebase';
import { createAdminUserAccount } from './sessionManager';
import { normalizeUserPermissions, type UserAccountSafe } from './userManager';
import { callAuthApi, AuthApiError } from './authApi';

// ─── Identitas (HARUS sama dengan api/auth.ts) ───────────────────

function usernameToEmail(username: string): string {
  // Titik di tepi/berurutan tidak sah di email. '+' tidak mungkin ada di username, jadi tetap unik.
  const local = /^\.|\.$|\.\./.test(username) ? username.replace(/\./g, '+') : username;
  return `${local}@jadhuman.id`;
}

function emailToUsername(email: string | null): string {
  return (email || '').split('@')[0].replace(/\+/g, '.');
}

function toAuthPassword(password: string): string {
  // Firebase mewajibkan minimal 6 karakter, JADHUMAN mengizinkan 4.
  return password.length >= 6 ? password : `${password}#jadhuman`;
}

// ─── Login ───────────────────────────────────────────────────────

const WRONG_CREDENTIAL_CODES = new Set([
  'auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email',
]);

/** Kesalahan login yang pesannya boleh langsung ditampilkan dan tidak dihitung sebagai salah password. */
export class LoginBlockedError extends Error {}

function toProfile(uid: string, data: DocumentData): UserAccountSafe {
  return {
    id: uid,
    username: data.username,
    displayName: data.displayName || data.username,
    role: 'user',
    permissions: normalizeUserPermissions(data.permissions),
    createdAt: data.createdAt || 0,
    updatedAt: data.updatedAt || 0,
  };
}

/** Profil akun menurut token Firebase + Firestore. Null = tidak terdaftar di JADHUMAN. */
async function loadProfile(user: User): Promise<UserAccountSafe | null> {
  const { claims } = await user.getIdTokenResult();
  if (claims.role === 'admin') return createAdminUserAccount(emailToUsername(user.email));
  if (claims.role !== 'user') return null;
  const snap = await getDoc(doc(db, 'jadhuman_users', user.uid));
  return snap.exists() ? toProfile(user.uid, snap.data()) : null;
}

async function trySignIn(username: string, password: string): Promise<UserAccountSafe | null> {
  try {
    const { user } = await signInWithEmailAndPassword(auth, usernameToEmail(username), toAuthPassword(password));
    const profile = await loadProfile(user);
    if (!profile) await signOut(auth);
    return profile;
  } catch (error: any) {
    if (WRONG_CREDENTIAL_CODES.has(error?.code)) return null;
    if (auth.currentUser) await signOut(auth).catch(() => {});
    if (error?.code === 'auth/too-many-requests') throw new LoginBlockedError('Terlalu banyak percobaan gagal. Tunggu beberapa menit lalu coba lagi.');
    if (error?.code === 'auth/user-disabled') throw new LoginBlockedError('Akun ini dinonaktifkan. Hubungi administrator.');
    throw error;
  }
}

/** Login dengan username + password. Melempar Error('invalid_credentials') bila salah. */
export async function signInWithUsername(username: string, password: string): Promise<UserAccountSafe> {
  const profile = await trySignIn(username, password);
  if (profile) return profile;

  // Akun lama yang belum pindah ke Firebase Auth: server memverifikasi hash lama lalu membuat akunnya.
  try {
    await callAuthApi('migrate', { username, password });
  } catch (error) {
    if (error instanceof AuthApiError && error.status === 401) throw new Error('invalid_credentials');
    if (error instanceof AuthApiError) throw new LoginBlockedError(error.message);
    throw error;
  }
  const migrated = await trySignIn(username, password);
  if (!migrated) throw new Error('invalid_credentials');
  return migrated;
}

export function signOutUser(): Promise<void> {
  return signOut(auth).catch(error => console.warn('[auth] Gagal logout Firebase:', error));
}

/**
 * Cocokkan sesi aplikasi dengan Firebase Auth. sessionStorage bisa diubah pengguna,
 * jadi identitas, peran, dan hak akses selalu diambil ulang dari Firebase. Perubahan hak akses
 * dan penghapusan akun oleh admin langsung berlaku tanpa memuat ulang halaman.
 */
export function watchProfile(onProfile: (profile: UserAccountSafe | null) => void): () => void {
  let active = true;
  let stopLive = () => {};
  const unsubscribe = onAuthStateChanged(auth, async user => {
    stopLive();
    stopLive = () => {};
    if (!user) { onProfile(null); return; }
    try {
      const profile = await loadProfile(user);
      if (!active || auth.currentUser?.uid !== user.uid) return;
      onProfile(profile);
      if (profile?.role !== 'user') return;
      stopLive();
      stopLive = onSnapshot(doc(db, 'jadhuman_users', user.uid), snap => {
        if (!active) return;
        if (snap.exists()) onProfile(toProfile(user.uid, snap.data()));
        else if (!snap.metadata.fromCache) onProfile(null);
      }, error => {
        if (active && error.code === 'permission-denied') onProfile(null);
      });
    } catch (error: any) {
      // Gangguan jaringan tidak boleh mengeluarkan pengguna; akses data tetap dijaga rules.
      if (active && ['permission-denied', 'auth/user-token-expired', 'auth/user-disabled'].includes(error?.code)) onProfile(null);
    }
  });
  return () => { active = false; stopLive(); unsubscribe(); };
}

// ─── Ubah kredensial sendiri ─────────────────────────────────────

/** Verifikasi password akun yang sedang login. False = password salah. */
async function confirmPassword(password: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user?.email) throw new Error('Sesi berakhir. Silakan login ulang.');
  try {
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, toAuthPassword(password)));
    return true;
  } catch (error: any) {
    if (WRONG_CREDENTIAL_CODES.has(error?.code)) return false;
    if (error?.code === 'auth/too-many-requests') throw new Error('Terlalu banyak percobaan gagal. Tunggu beberapa menit.');
    throw new Error('Tidak dapat terhubung ke server. Coba lagi.');
  }
}

export async function changeOwnPassword(oldPassword: string, newPassword: string): Promise<boolean> {
  if (!await confirmPassword(oldPassword)) return false;
  await updatePassword(auth.currentUser!, toAuthPassword(newPassword));
  return true;
}

export async function changeAdminUsername(username: string, password: string): Promise<boolean> {
  if (!await confirmPassword(password)) return false;
  await callAuthApi('renameAdmin', { username });
  // Ganti email mencabut token lama; login ulang agar sesi tetap jalan.
  await signInWithEmailAndPassword(auth, usernameToEmail(username), toAuthPassword(password));
  return true;
}
