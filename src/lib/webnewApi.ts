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

export function resolveWebnewLampiranUrl(lampiran: any): string {
  // Some endpoints return the attachment as an object instead of a string.
  const source = lampiran && typeof lampiran === 'object'
    ? (lampiran.url || lampiran.path || lampiran.lampiran || lampiran.file || lampiran.data || '')
    : lampiran;
  const raw = String(source || '').trim();
  if (!raw) return '';
  // Data URI (base64) dan blob URL harus dipakai apa adanya.
  if (/^(https?:|data:|blob:)/i.test(raw)) return raw;
  // Some older records contain an un-prefixed base64 payload. Detect the
  // common PDF/image signatures instead of turning it into a server path.
  if (/^JVBERi0/i.test(raw)) return `data:application/pdf;base64,${raw}`;
  if (/^\/9j\//.test(raw)) return `data:image/jpeg;base64,${raw}`;
  if (/^iVBORw0KGgo/i.test(raw)) return `data:image/png;base64,${raw}`;
  // web-new may return paths like "uploads/..." or "/uploads/..."
  if (raw.startsWith('//')) return `https:${raw}`;
  if (raw.startsWith('/')) return `https://presensi.ponorogo.go.id${raw}`;
  return `https://presensi.ponorogo.go.id/${raw.replace(/^\/+/, '')}`;
}

export function buildWebnewFileProxyUrl(url: string, token?: string | null): string {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (/^(data:|blob:)/i.test(raw)) return raw;
  // Sudah proxy lokal
  if (raw.startsWith('/api/webnew-file-proxy')) return raw;
  try {
    const u = new URL(raw, window.location.origin);
    const isPresensiHost = u.hostname === 'presensi.ponorogo.go.id';
    const isLocalProxy = u.origin === window.location.origin && u.pathname.startsWith('/api/webnew-file-proxy');
    if (isLocalProxy) return raw;
    if (isPresensiHost) {
      const params = new URLSearchParams();
      params.set('url', u.toString());
      if (token) params.set('token', token);
      return `/api/webnew-file-proxy?${params.toString()}`;
    }
  } catch {
    // bukan URL absolut; coba treat sebagai path presensi
    if (raw.startsWith('/')) {
      const params = new URLSearchParams();
      params.set('path', raw);
      if (token) params.set('token', token);
      return `/api/webnew-file-proxy?${params.toString()}`;
    }
  }
  return raw;
}

export function isImageLampiran(item: any): boolean {
  const rawLampiran = String(item?.lampiran || item?.lampiranUrl || item?.fileLampiran || '').trim().toLowerCase();
  if (rawLampiran.startsWith('data:image/')) return true;
  const t = String(item?.lampiranType || item?.filetype || item?.fileType || '').toLowerCase();
  const name = String(item?.filename || item?.lampiran || '').toLowerCase();
  if (t.startsWith('image/')) return true;
  if (/^data:image\//.test(name)) return true;
  return /\.(jpg|jpeg|png|gif|webp|bmp)(\?|$)/i.test(name);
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
