export default async function handler(req: any, res: any) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
    return res.status(204).end();
  }
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method Not Allowed' });

  try {
    const rawUrl = typeof req.query?.url === 'string' ? req.query.url : '';
    const rawPath = typeof req.query?.path === 'string' ? req.query.path : '';
    const target = rawUrl || (rawPath ? `https://presensi.ponorogo.go.id${rawPath.startsWith('/') ? rawPath : `/${rawPath}`}` : '');
    const parsed = new URL(target);
    if (parsed.hostname !== 'presensi.ponorogo.go.id') return res.status(400).json({ error: 'URL file tidak diizinkan' });

    const token = typeof req.query?.token === 'string' ? req.query.token.replace(/^Bearer\s+/i, '').trim() : '';
    const headers: Record<string, string> = {
      Accept: 'application/pdf,image/*,*/*;q=0.8',
      Origin: 'https://presensi.ponorogo.go.id',
      Referer: 'https://presensi.ponorogo.go.id/web-new/',
      'User-Agent': 'Mozilla/5.0',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
      headers['X-Access-Token'] = token;
      headers['X-Auth-Token'] = token;
      headers.Token = token;
    }
    const fetchFile = async (url: string) => {
      const response = await fetch(url, { headers });
      return { response, body: Buffer.from(await response.arrayBuffer()) };
    };
    let result = await fetchFile(parsed.toString());
    // Older web-new records use /files, while newer deployments use /web-new/files.
    if (!result.response.ok && parsed.pathname.startsWith('/files/')) {
      const alternate = new URL(parsed.toString());
      alternate.pathname = `/web-new${alternate.pathname}`;
      result = await fetchFile(alternate.toString());
    }
    if (!result.response.ok) return res.status(result.response.status).send(result.body);
    const signature = result.body.subarray(0, 4).toString('ascii');
    let contentType = result.response.headers.get('content-type') || 'application/octet-stream';
    if (signature === '%PDF') contentType = 'application/pdf';
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.status(200).send(result.body);
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || 'Gagal mengambil lampiran' });
  }
}
