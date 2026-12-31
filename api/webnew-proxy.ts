export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST,PUT,DELETE');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const { path, method, payload, token, params, fileBase64, fileName, fileContentType, fieldName, fileFields, base: apiBase } = req.body || {};
    if (!path || typeof path !== 'string' || !path.startsWith('/') || /(^|\/)(\.|%2e){2}(\/|$)|\\/i.test(path)) {
      return res.status(400).json({ error: 'path tidak valid' });
    }

    const base = apiBase === 'old'
      ? 'https://presensi.ponorogo.go.id/api'
      : 'https://presensi.ponorogo.go.id/web-new/api';
    const url = new URL(base + path);
    if (params && typeof params === 'object') {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
      }
    }

    const headers: Record<string, string> = {
      'Accept': 'application/json, text/plain, */*',
      'Origin': 'https://presensi.ponorogo.go.id',
      'Referer': 'https://presensi.ponorogo.go.id/web-new/',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    };
    if (token && typeof token === 'string') {
      const cleanToken = token.replace(/^Bearer\s+/i, '').trim();
      headers['Authorization'] = `Bearer ${cleanToken}`;
      // Compatibility with web-new deployments that do not read Authorization.
      headers['X-Access-Token'] = cleanToken;
      headers['X-Auth-Token'] = cleanToken;
      headers['X-Token'] = cleanToken;
      headers['Access-Token'] = cleanToken;
      headers['access-token'] = cleanToken;
      headers['Token'] = cleanToken;
      // web-new's browser client also sends these cookie names on protected calls.
      const userCookie = JSON.stringify({ username: 'web-admin', jenisUser: 'WEB', active: true });
      headers.Cookie = `presensi_new_token=${encodeURIComponent(cleanToken)}; presensi_new_token_user=${encodeURIComponent(userCookie)}`;
    }

    const upperMethod = String(method || 'GET').toUpperCase();
    const fetchOptions: RequestInit = { method: upperMethod, headers };

    // Upload mode: forward as real multipart/form-data to web-new (same as original Jathilan/web-new)
    if (fileBase64 && typeof fileBase64 === 'string') {
      const raw = fileBase64.includes(',') ? fileBase64.split(',')[1] : fileBase64;
      const buf = Buffer.from(raw, 'base64');
      const mime = fileContentType || (fileBase64.match(/^data:([^;]+);/)?.[1]) || 'application/octet-stream';
      const fname = (typeof fileName === 'string' && fileName.trim()) ? fileName.trim() : 'lampiran';
      const form = new FormData();
      if (fileFields && typeof fileFields === 'object') {
        for (const [k, v] of Object.entries(fileFields)) form.append(k, String(v));
      }
      form.append((typeof fieldName === 'string' && fieldName) ? fieldName : 'lampiran', new Blob([buf], { type: mime }), fname);
      (fetchOptions as any).body = form;
      // don't set Content-Type manually; fetch will set boundary
    } else if (upperMethod !== 'GET' && upperMethod !== 'HEAD') {
      headers['Content-Type'] = 'application/json';
      fetchOptions.body = JSON.stringify(payload ?? {});
    }

    const response = await fetch(url.toString(), fetchOptions);
    const contentType = response.headers.get('content-type') || '';
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (contentType.includes('application/json')) {
      try {
        const json = JSON.parse(buffer.toString('utf-8'));
        return res.status(response.status).json(json);
      } catch {
        // fallthrough
      }
    }

    // Gambar dan berkas (mis. ekspor Excel) dikirim sebagai base64 agar isinya utuh.
    if (/^image\/|spreadsheet|ms-excel|octet-stream/i.test(contentType)) {
      return res.status(response.status).json({
        success: response.status >= 200 && response.status < 300,
        contentType,
        base64: buffer.toString('base64'),
      });
    }

    // Fallback: try json, else return text
    const text = buffer.toString('utf-8');
    try {
      const json = JSON.parse(text);
      return res.status(response.status).json(json);
    } catch {
      return res.status(response.status).json({ error: 'Non-JSON response from upstream', status: response.status, contentType, text: text.slice(0, 500) });
    }
  } catch (err: any) {
    console.error('webnew-proxy error:', err);
    return res.status(500).json({ error: err?.message || 'Internal server error' });
  }
}
