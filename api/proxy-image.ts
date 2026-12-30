import http from 'http';
import https from 'https';

const DIRECT_IP = process.env.PRESENSI_DIRECT_IP || '103.109.206.102';
const IMAGE_HOST = process.env.ABSENSI_BASE_HOST || '103.109.206.102';

type ImageResponse = { status: number; contentType: string; body: Buffer };

function getImage(path: string, viaHttps: boolean): Promise<ImageResponse> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
    };
    const onResponse = (upstream: http.IncomingMessage) => {
      const chunks: Buffer[] = [];
      upstream.on('data', (chunk: Buffer) => chunks.push(chunk));
      upstream.on('error', reject);
      upstream.on('end', () => resolve({
        status: upstream.statusCode || 502,
        contentType: String(upstream.headers['content-type'] || ''),
        body: Buffer.concat(chunks),
      }));
    };
    // Sertifikat diabaikan hanya untuk koneksi langsung ke IP ini, bukan seluruh proses.
    const request = viaHttps
      ? https.request({ hostname: DIRECT_IP, port: 443, path: `/api-image${path}`, headers: { ...headers, Host: 'presensi.ponorogo.go.id' }, rejectUnauthorized: false }, onResponse)
      : http.request({ hostname: IMAGE_HOST, port: 8087, path, headers }, onResponse);
    request.on('error', reject);
    request.setTimeout(15000, () => request.destroy(new Error('Timeout')));
    request.end();
  });
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const { path, use_base_url } = req.query;
  if (!path || typeof path !== 'string') {
    return res.status(400).json({ error: 'Path is required' });
  }
  const cleanPath = encodeURI(`/${path.trim()}`.replace(/\/+/g, '/')).replace(/%25/g, '%');

  const httpsFirst = use_base_url === 'true';
  let status = 502;
  for (const viaHttps of [httpsFirst, !httpsFirst]) {
    try {
      const image = await getImage(cleanPath, viaHttps);
      if (image.status >= 200 && image.status < 300) {
        if (image.contentType) res.setHeader('Content-Type', image.contentType);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        return res.status(200).send(image.body);
      }
      status = image.status;
    } catch (err: any) {
      console.error('Proxy image error:', err?.message || err);
    }
  }
  return res.status(status >= 400 ? status : 502).json({ error: 'Gagal memuat gambar dari kedua server' });
}
