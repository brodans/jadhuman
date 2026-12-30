import { publishApiTraffic } from '../api';

export type WebNewSession = { token: string; username: string; fullname: string; roleName: string; kodeInstansi?: string | null; };

const WEBNEW_SESSION_KEY = 'jadhuman_webnew_session';

export function loadWebNewSession(): WebNewSession | null {
  try {
    const raw = localStorage.getItem(WEBNEW_SESSION_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (p && typeof p.token === 'string' && p.token) return p as WebNewSession;
  } catch {}
  return null;
}

export function saveWebNewSession(s: WebNewSession | null) {
  try {
    if (!s) localStorage.removeItem(WEBNEW_SESSION_KEY);
    else localStorage.setItem(WEBNEW_SESSION_KEY, JSON.stringify(s));
  } catch {}
}

function isWebNewAuthError(err: any): boolean {
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('unauthorized') ||
    msg.includes('forbidden') ||
    msg.includes('invalid token') ||
    msg.includes('token expired') ||
    msg.includes('jwt') ||
    msg.includes('sesi') && msg.includes('habis') ||
    /\b(401|403)\b/.test(msg)
  );
}

export async function webnewApi(body: any) {
  const startedAt = performance.now();
  const requestTimestamp = new Date().toISOString();
  const endpoint = `[ADMIN] ${String(body?.method || 'GET').toUpperCase()} ${String(body?.path || '')}`;
  const payload = {
    ...body,
    token: body?.token ? '***' : undefined,
    fileBase64: body?.fileBase64 ? `[base64:${String(body.fileBase64).length} chars]` : undefined,
  };

  let res: Response;
  let text: string;
  const controller = new AbortController();
  const timeoutMs = body?.fileBase64 ? 120000 : 45000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    res = await fetch('/api/webnew-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    text = await res.text();
  } catch (e: any) {
    const duration = Math.round(performance.now() - startedAt);
    const isAbort = e?.name === 'AbortError';
    const raw = String(e?.message || e || '');
    const isNetwork = !isAbort && (/failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(raw) || e?.name === 'TypeError');
    const message = isAbort
      ? `Permintaan timeout setelah ${Math.round(timeoutMs / 1000)} detik. Coba lagi.`
      : isNetwork
        ? 'Tidak ada koneksi internet/sinyal. Periksa jaringan lalu coba lagi.'
        : `Koneksi gagal: ${raw || 'Terjadi kesalahan jaringan.'}`;
    publishApiTraffic({ endpoint, payload, error: message, duration, timestamp: requestTimestamp });
    const err: any = new Error(message);
    err.code = isAbort ? 'WEBNEW_TIMEOUT' : (isNetwork ? 'WEBNEW_NETWORK' : 'WEBNEW_CONNECTION');
    throw err;
  } finally {
    clearTimeout(timer);
  }

  let data: any = null;
  try { data = JSON.parse(text); } catch { data = { error: text.slice(0, 300) }; }
  const duration = Math.round(performance.now() - startedAt);

  if (!res.ok) {
    const msg = data?.error || data?.message || data?.msg || `HTTP ${res.status}`;
    const message = typeof msg === 'string' ? msg : JSON.stringify(msg);
    publishApiTraffic({ endpoint, payload, error: message, status: res.status, duration, timestamp: requestTimestamp });
    const lower = message.toLowerCase();
    const looksLikeNetwork = res.status >= 500 && /fetch failed|network|timed out|timeout|econn|enotfound|socket|upstream/i.test(lower);
    const isLoginRequest = String(body?.path || '').includes('/user/login');
    // API lama (base 'old') memakai sesi terpisah; penolakannya tidak berarti token web-new habis.
    const isOldApi = body?.base === 'old';
    if (!isOldApi && (res.status === 401 || res.status === 403 || isWebNewAuthError(message)) && !isLoginRequest && body?.token) {
      saveWebNewSession(null);
      const err: any = new Error('Sesi web admin habis atau tidak valid. Silakan login ulang.');
      err.code = 'WEBNEW_AUTH';
      throw err;
    }
    if (isLoginRequest && (res.status === 400 || res.status === 401 || res.status === 403)) {
      const msgLower = message.toLowerCase();
      const isCaptcha = /captcha/.test(msgLower);
      const isCred = /password|username|user|sandi|kredensial|login|salah|invalid|unauthori|not found|tidak ditemukan/.test(msgLower);
      const friendly = isCaptcha
        ? 'Captcha salah atau sudah kedaluwarsa. Silakan isi captcha baru.'
        : isCred
          ? 'Username atau password salah. Periksa kembali.'
          : (message || 'Login gagal. Periksa username, password, dan captcha.');
      const err: any = new Error(friendly);
      err.code = 'WEBNEW_LOGIN_FAILED';
      throw err;
    }
    if (looksLikeNetwork) {
      const err: any = new Error('Tidak dapat terhubung ke server presensi. Periksa koneksi internet/sinyal lalu coba lagi.');
      err.code = 'WEBNEW_NETWORK';
      throw err;
    }
    throw new Error(message);
  }

  publishApiTraffic({ endpoint, payload, response: data, status: res.status, duration, timestamp: requestTimestamp });
  return data;
}
