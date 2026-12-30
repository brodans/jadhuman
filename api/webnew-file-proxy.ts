/**
 * GET /api/webnew-file-proxy: ambil lampiran web-new.
 *
 *   ?path=  nilai kolom `lampiran` apa adanya (path relatif di server presensi)
 *   ?url=   URL lengkap di host presensi
 *
 * Urutannya sama dengan web-new: `/web-new/api/files?path=…` (butuh sesi admin), lalu server
 * gambar publik `/api-image/…`. Token dikirim lewat header X-Webnew-Token agar tidak tercatat di log URL.
 * Dipakai oleh Vercel dan src/api/server.ts. Berdiri sendiri: function di sini tidak bisa impor relatif.
 */
import { Readable } from 'node:stream';

const ORIGIN = 'https://presensi.ponorogo.go.id';
const IMAGE_SERVER_IP = '103.109.206.102';
const TIMEOUT_MS = 25000;

function buildCandidates(rawPath: string, rawUrl: string): string[] {
  let path = rawPath;
  if (rawUrl) {
    if (!URL.canParse(rawUrl)) return [];
    const url = new URL(rawUrl);
    if (url.hostname !== new URL(ORIGIN).hostname && url.hostname !== IMAGE_SERVER_IP) return [];
    // Sudah menunjuk ke penyaji file yang benar.
    if (/^\/(web-new\/api\/files|api-image\/)/.test(url.pathname)) return [`${ORIGIN}${url.pathname}${url.search}`];
    path = decodeURIComponent(url.pathname);
  }
  if (!path) return [];
  const segments = path.replace(/^\/+/, '').split('/');
  if (segments.includes('..')) return [];
  return [
    `${ORIGIN}/web-new/api/files?path=${encodeURIComponent(path)}`,
    `${ORIGIN}/api-image/${segments.map(encodeURIComponent).join('/')}`,
  ];
}

function buildHeaders(token: string): Record<string, string> {
  // Sama dengan api/webnew-proxy.ts.
  const headers: Record<string, string> = {
    Accept: 'application/json, text/plain, */*',
    Origin: ORIGIN,
    Referer: `${ORIGIN}/web-new/`,
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  };
  if (token) {
    const user = JSON.stringify({ username: 'web-admin', jenisUser: 'WEB', active: true });
    headers.Authorization = `Bearer ${token}`;
    headers['X-Access-Token'] = token;
    headers.Cookie = `presensi_new_token=${encodeURIComponent(token)}; presensi_new_token_user=${encodeURIComponent(user)}`;
  }
  return headers;
}

/** Server presensi kadang membalas halaman HTML atau JSON error dengan status 200. */
function isFile(response: Response): boolean {
  return response.ok && !/^(text\/html|application\/json)/i.test(response.headers.get('content-type') || '');
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method Not Allowed' });

  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  let candidates: string[];
  try { candidates = buildCandidates(text(req.query?.path), text(req.query?.url)); } catch { candidates = []; }
  if (!candidates.length) return res.status(400).json({ error: 'Alamat lampiran tidak valid.' });

  const token = text(req.headers?.['x-webnew-token']).replace(/^Bearer\s+/i, '');
  let status = 0;
  for (const target of candidates) {
    try {
      const isPrivate = target.includes('/web-new/');
      const response = await fetch(target, {
        headers: buildHeaders(isPrivate ? token : ''),
        redirect: 'manual', // pengalihan berarti halaman login, bukan file
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!isFile(response) || !response.body) {
        await response.body?.cancel();
        // Alasan dari penyaji utama lebih berguna daripada 404 server cadangan.
        status ||= response.status >= 300 && response.status < 400 ? 401 : response.status;
        continue;
      }
      // Jenis asli dikenali di aplikasi dari isinya; di sini file tidak boleh dijalankan sebagai halaman.
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', 'sandbox');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.setHeader('Vary', 'X-Webnew-Token');
      res.status(200);
      // Dialirkan: balasan utuh di Vercel dibatasi 4,5 MB.
      const stream = Readable.fromWeb(response.body as any);
      stream.on('error', () => res.destroy());
      stream.pipe(res);
      return;
    } catch (error: any) {
      console.error('[webnew-file-proxy]', error?.name || error);
      status ||= 504;
    }
  }

  if (status === 401) return res.status(401).json({ error: 'Sesi admin web-new sudah habis. Login ulang, lalu buka lagi lampirannya.' });
  if (status === 404 || status === 200) return res.status(404).json({ error: 'File lampiran tidak ada di server presensi.' });
  if (status === 504) return res.status(504).json({ error: 'Server presensi tidak merespons. Coba lagi.' });
  return res.status(502).json({ error: `Server presensi menolak permintaan lampiran (HTTP ${status}).` });
}
