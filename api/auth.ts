/**
 * /api/auth: operasi akun yang wajib lewat server (Firebase Admin SDK).
 *
 *   migrate         tanpa login: pindahkan akun lama (hash di Firestore) ke Firebase Auth
 *   createUser      admin
 *   updateUser      admin
 *   deleteUser      admin
 *   renameAdmin     admin, login ulang maksimal 5 menit terakhir
 *
 * Dipakai oleh Vercel (serverless) dan src/api/server.ts (Express). File ini sengaja berdiri
 * sendiri karena serverless function di project ini tidak bisa memakai import relatif.
 */
import { createHash } from 'node:crypto';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import bcrypt from 'bcryptjs';
import CryptoJS from 'crypto-js';

const USERS = 'jadhuman_users';
const SERVER_LOGINS = 'jadhuman_server_logins';
const THROTTLE = 'auth_throttle';
const ADMIN_UID = 'admin';

const USERNAME_REGEX = /^[a-z0-9_.-]{2,32}$/;
const MAX_FAILURES = 10;
const LOCK_MS = 15 * 60 * 1000;

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// ─── Firebase Admin ──────────────────────────────────────────────

function ensureApp(): void {
  if (getApps().length) return;

  // Emulator lokal tidak memakai kredensial.
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST && process.env.FIRESTORE_EMULATOR_HOST) {
    initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'demo-jadhuman' });
    return;
  }

  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  let projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;
  let clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  let privateKey = process.env.FIREBASE_PRIVATE_KEY;
  if (raw) {
    const sa = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'));
    projectId = sa.project_id;
    clientEmail = sa.client_email;
    privateKey = sa.private_key;
  }
  if (!projectId || !clientEmail || !privateKey) {
    throw new HttpError(503, 'Layanan akun belum dikonfigurasi: FIREBASE_SERVICE_ACCOUNT belum diisi di server.');
  }
  initializeApp({
    credential: cert({ projectId, clientEmail, privateKey: privateKey.replace(/\\n/g, '\n') }),
    projectId,
  });
}

// ─── Identitas (HARUS sama dengan src/lib/auth.ts) ───────────────

function usernameToEmail(username: string): string {
  // Titik di tepi/berurutan tidak sah di email. '+' tidak mungkin ada di username, jadi tetap unik.
  const local = /^\.|\.$|\.\./.test(username) ? username.replace(/\./g, '+') : username;
  return `${local}@jadhuman.id`;
}

function toAuthPassword(password: string): string {
  // Firebase mewajibkan minimal 6 karakter, JADHUMAN mengizinkan 4.
  return password.length >= 6 ? password : `${password}#jadhuman`;
}

// ─── Validasi ────────────────────────────────────────────────────

function parseUsername(value: unknown): string {
  const username = typeof value === 'string' ? value.toLowerCase().trim() : '';
  if (!username) throw new HttpError(400, 'Username tidak boleh kosong.');
  if (username.length < 2 || username.length > 32) throw new HttpError(400, 'Username harus 2–32 karakter.');
  if (!USERNAME_REGEX.test(username)) throw new HttpError(400, 'Username hanya boleh huruf kecil, angka, _ . -');
  return username;
}

function parsePassword(value: unknown): string {
  if (typeof value !== 'string' || value.length < 4) throw new HttpError(400, 'Password minimal 4 karakter.');
  if (value.length > 128) throw new HttpError(400, 'Password terlalu panjang (maks 128 karakter).');
  return value;
}

function parsePermissions(value: unknown): Record<string, boolean> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, 'Hak akses tidak valid.');
  const entries = Object.entries(value);
  if (entries.length > 100 || entries.some(([key, allowed]) => !/^[a-zA-Z]{1,64}$/.test(key) || typeof allowed !== 'boolean')) {
    throw new HttpError(400, 'Hak akses tidak valid.');
  }
  return Object.fromEntries(entries);
}

function parseUserId(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(value) || value === ADMIN_UID) {
    throw new HttpError(400, 'ID akun tidak valid.');
  }
  return value;
}

// ─── Verifikasi hash lama (hanya untuk migrasi) ──────────────────

const LEGACY_FIXED_SALT = '$2b$10$T8Zq3/b2u7xL/8Lh.l3.hO';

function matchesLegacyEncrypted(password: string, encrypted: unknown): boolean {
  if (typeof encrypted !== 'string' || !encrypted) return false;
  return [process.env.VITE_APP_SECRET, 'jadhuman_secret_2026_super_secure_key_123'].some(secret => {
    if (!secret) return false;
    try { return CryptoJS.AES.decrypt(encrypted, secret).toString(CryptoJS.enc.Utf8) === password; }
    catch { return false; }
  });
}

async function matchesLegacyHash(password: string, hash: unknown): Promise<boolean> {
  if (typeof hash !== 'string' || !hash) return false;
  return bcrypt.compare(password, hash).catch(() => false);
}

async function matchesLegacyPin(pin: string, hash: unknown): Promise<boolean> {
  const layer1 = await bcrypt.hash(pin, LEGACY_FIXED_SALT);
  return matchesLegacyHash(CryptoJS.SHA256(layer1).toString(), hash);
}

// ─── Akun ────────────────────────────────────────────────────────

const errorCode = (error: unknown): string => String((error as { code?: string })?.code || '');

async function saveAuthUser(uid: string, username: string, password: string, role: 'admin' | 'user'): Promise<void> {
  const auth = getAuth();
  const account = { email: usernameToEmail(username), password: toAuthPassword(password), displayName: username };
  try {
    await auth.updateUser(uid, account);
  } catch (error) {
    if (errorCode(error) !== 'auth/user-not-found') throw error;
    await auth.createUser({ uid, ...account });
  }
  await auth.setCustomUserClaims(uid, { role });
}

/** Ganti email akun dari domain lama. Username dan password tetap. False = tidak ada akun lama. */
async function moveToCurrentDomain(username: string): Promise<boolean> {
  const email = usernameToEmail(username);
  try {
    const { uid } = await getAuth().getUserByEmail(email.replace(/@.*$/, '@jadhuman.local'));
    await getAuth().updateUser(uid, { email });
    return true;
  } catch (error) {
    if (errorCode(error) === 'auth/user-not-found') return false;
    throw error;
  }
}

async function getAdminUsername(): Promise<string> {
  const snap = await getFirestore().doc('settings/auth').get();
  return String(snap.data()?.adminUsername || 'admin').toLowerCase().trim();
}

async function assertUsernameFree(username: string, ownUid: string): Promise<void> {
  const taken = new HttpError(409, `Username "${username}" sudah dipakai.`);
  if (ownUid !== ADMIN_UID && (username === 'admin' || username === await getAdminUsername())) throw taken;
  const same = await getFirestore().collection(USERS).where('username', '==', username).get();
  if (same.docs.some(item => item.id !== ownUid)) throw taken;
}

/** Salin login server presensi milik akun ke dokumen yang hanya bisa dibaca pemiliknya. */
async function copyServerLogin(uid: string, username: string): Promise<void> {
  const db = getFirestore();
  const legacyKey = (name: string) => `login_${name.replace(/[^a-zA-Z0-9_]/g, '_')}`;
  const target = db.collection(SERVER_LOGINS).doc(uid);
  const [source, existing, users, adminUsername] = await Promise.all([
    db.collection('settings').doc(legacyKey(username)).get(),
    target.get(),
    db.collection(USERS).select('username').get(),
    getAdminUsername(),
  ]);
  if (!source.exists || existing.exists) return;
  // "a.b" dan "a_b" dulu berbagi satu dokumen; pemiliknya tidak bisa dipastikan, jadi jangan disalin.
  const owners = [adminUsername, ...users.docs.map(item => String(item.get('username') || ''))]
    .filter(name => legacyKey(name) === legacyKey(username));
  if (new Set(owners).size > 1) return;
  await target.set(source.data()!);
}

async function migrate(body: Record<string, unknown>) {
  const username = typeof body.username === 'string' ? body.username.toLowerCase().trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const invalid = new HttpError(401, 'invalid_credentials');
  if (!USERNAME_REGEX.test(username) || !password || password.length > 128) throw invalid;

  const db = getFirestore();
  const settingsRef = db.doc('settings/auth');
  const [settings, users] = await Promise.all([
    settingsRef.get(),
    db.collection(USERS).where('username', '==', username).limit(1).get(),
  ]);
  const adminData = settings.data() || {};
  const isAdminName = username === String(adminData.adminUsername || 'admin').toLowerCase().trim();
  const adminPending = isAdminName && !!(adminData.pinHash || adminData.pinEncrypted);
  const userDoc = users.docs.find(item => item.id !== ADMIN_UID);
  const userPending = !!userDoc && !!(userDoc.get('passwordHash') || userDoc.get('passwordEncrypted'));
  if (!adminPending && !userPending) {
    // Sudah pindah atau tidak ada: Firebase Auth yang berwenang dan membatasi percobaannya.
    // Akun yang dibuat saat domainnya masih .local cukup diganti emailnya, lalu login diulang aplikasi.
    if (await moveToCurrentDomain(username)) return { ok: true };
    throw invalid;
  }

  const throttleRef = db.collection(THROTTLE).doc(createHash('sha256').update(username).digest('hex'));
  // Dicatat sebelum verifikasi agar percobaan paralel tidak lolos dari batas.
  await db.runTransaction(async tx => {
    const data = (await tx.get(throttleRef)).data();
    const active = data && Date.now() - Number(data.startedAt) < LOCK_MS;
    const count = active ? Number(data.count) || 0 : 0;
    if (count >= MAX_FAILURES) throw new HttpError(429, 'Terlalu banyak percobaan gagal. Coba lagi 15 menit lagi.');
    tx.set(throttleRef, { count: count + 1, startedAt: active ? data.startedAt : Date.now() });
  });

  const clearLegacy = { passwordHash: FieldValue.delete(), passwordEncrypted: FieldValue.delete() };
  if (adminPending && (matchesLegacyEncrypted(password, adminData.pinEncrypted) || await matchesLegacyPin(password, adminData.pinHash))) {
    await saveAuthUser(ADMIN_UID, username, password, 'admin');
    await copyServerLogin(ADMIN_UID, username);
    // Hash lama dihapus paling akhir: selama masih ada, migrasi yang terputus bisa diulang.
    await settingsRef.set({ adminUsername: username, pinHash: FieldValue.delete(), pinEncrypted: FieldValue.delete(), updatedAt: Date.now() }, { merge: true });
  } else if (userPending && !isAdminName && (await matchesLegacyHash(password, userDoc.get('passwordHash')) || matchesLegacyEncrypted(password, userDoc.get('passwordEncrypted')))) {
    // Peran selalu 'user': isi dokumen lama pernah bisa ditulis siapa pun, jadi tidak dipercaya.
    await saveAuthUser(userDoc.id, username, password, 'user');
    await copyServerLogin(userDoc.id, username);
    await userDoc.ref.update({ ...clearLegacy, role: 'user', updatedAt: Date.now() });
  } else {
    throw invalid;
  }
  await throttleRef.delete();
  return { ok: true };
}

async function requireAdmin(req: any): Promise<DecodedIdToken> {
  const token = /^Bearer (.+)$/.exec(String(req.headers?.authorization || ''))?.[1];
  if (!token) throw new HttpError(401, 'Sesi berakhir. Silakan login ulang.');
  const decoded = await getAuth().verifyIdToken(token, true).catch(() => {
    throw new HttpError(401, 'Sesi berakhir. Silakan login ulang.');
  });
  if (decoded.role !== 'admin') throw new HttpError(403, 'Hanya administrator yang boleh melakukan ini.');
  return decoded;
}

async function createUser(body: Record<string, unknown>) {
  const username = parseUsername(body.username);
  const password = parsePassword(body.password);
  const permissions = parsePermissions(body.permissions);
  await assertUsernameFree(username, '');

  const ref = getFirestore().collection(USERS).doc();
  const now = Date.now();
  const user = { id: ref.id, username, role: 'user', displayName: username, permissions, createdAt: now, updatedAt: now };
  await getAuth().createUser({ uid: ref.id, email: usernameToEmail(username), password: toAuthPassword(password), displayName: username });
  try {
    await getAuth().setCustomUserClaims(ref.id, { role: 'user' });
    await ref.create(user);
  } catch (error) {
    await getAuth().deleteUser(ref.id).catch(() => {});
    throw error;
  }
  return { ok: true, user };
}

async function updateUser(body: Record<string, unknown>) {
  const id = parseUserId(body.id);
  const ref = getFirestore().collection(USERS).doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpError(404, 'Akun tidak ditemukan.');

  const patch: Record<string, unknown> = { updatedAt: Date.now() };
  const oldUsername = String(snap.get('username') || '');
  const username = body.username === undefined ? oldUsername : parseUsername(body.username);
  const password = body.password ? parsePassword(body.password) : '';
  if (body.permissions !== undefined) patch.permissions = parsePermissions(body.permissions);
  if (username !== oldUsername) {
    await assertUsernameFree(username, id);
    patch.username = username;
    patch.displayName = username;
  }

  if (password) {
    await saveAuthUser(id, username, password, 'user');
    await copyServerLogin(id, oldUsername);
    patch.passwordHash = FieldValue.delete();
    patch.passwordEncrypted = FieldValue.delete();
  } else if (username !== oldUsername) {
    await copyServerLogin(id, oldUsername);
    await getAuth().updateUser(id, { email: usernameToEmail(username), displayName: username }).catch(error => {
      // Belum pernah login sejak pindah ke Firebase Auth: cukup dokumennya yang berubah.
      if (errorCode(error) !== 'auth/user-not-found') throw error;
    });
  }
  await ref.update(patch);
  return { ok: true };
}

async function deleteUser(body: Record<string, unknown>) {
  const id = parseUserId(body.id);
  const db = getFirestore();
  if (!(await db.collection(USERS).doc(id).get()).exists) throw new HttpError(404, 'Akun tidak ditemukan.');
  await getAuth().deleteUser(id).catch(error => {
    if (errorCode(error) !== 'auth/user-not-found') throw error;
  });
  await db.batch().delete(db.collection(USERS).doc(id)).delete(db.collection(SERVER_LOGINS).doc(id)).commit();
  return { ok: true };
}

async function renameAdmin(body: Record<string, unknown>, caller: DecodedIdToken) {
  if (Date.now() / 1000 - caller.auth_time > 300) throw new HttpError(401, 'Konfirmasi password diperlukan.');
  const username = parseUsername(body.username);
  await assertUsernameFree(username, caller.uid);
  await getAuth().updateUser(caller.uid, { email: usernameToEmail(username), displayName: username });
  await getFirestore().doc('settings/auth').set({ adminUsername: username, updatedAt: Date.now() }, { merge: true });
  return { ok: true };
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    ensureApp();
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if (body.action === 'migrate') return res.status(200).json(await migrate(body));

    const caller = await requireAdmin(req);
    switch (body.action) {
      case 'createUser': return res.status(200).json(await createUser(body));
      case 'updateUser': return res.status(200).json(await updateUser(body));
      case 'deleteUser': return res.status(200).json(await deleteUser(body));
      case 'renameAdmin': return res.status(200).json(await renameAdmin(body, caller));
      default: throw new HttpError(400, 'Aksi tidak dikenal.');
    }
  } catch (error) {
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
    if (errorCode(error) === 'auth/email-already-exists') return res.status(409).json({ error: 'Username sudah dipakai.' });
    console.error('[api/auth]', errorCode(error) || (error as Error)?.message);
    return res.status(500).json({ error: 'Layanan akun sedang bermasalah. Coba lagi.' });
  }
}
