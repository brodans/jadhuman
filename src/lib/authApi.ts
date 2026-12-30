import { auth } from './firebase';

export class AuthApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Panggil /api/auth dengan token Firebase akun yang sedang login (bila ada). */
export async function callAuthApi(action: string, payload: Record<string, unknown>): Promise<any> {
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch('/api/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ ...payload, action }),
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new AuthApiError(res.ok ? 502 : res.status, data?.error || `Layanan akun tidak tersedia (HTTP ${res.status}).`);
  }
  return data;
}
