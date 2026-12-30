const ABSENSI_BASE_HOST = process.env.ABSENSI_BASE_HOST || '103.109.206.102';
const ABSENSI_API_URL = `http://${ABSENSI_BASE_HOST}:8089/Ponorogo-absensApi/index.php`;

/**
 * Versi serverless dari /api/proxy-multipart di src/api/server.ts.
 * Meneruskan pengajuan izin (field teks + lampiran base64) sebagai multipart/form-data.
 */
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const { endpoint, fields, file } = req.body || {};
    if (typeof endpoint !== 'string' || !endpoint.startsWith('/')) {
      return res.status(400).json({ error: 'endpoint wajib diisi.' });
    }

    const form = new FormData();
    if (fields && typeof fields === 'object') {
      for (const [key, value] of Object.entries(fields)) {
        if (value !== undefined && value !== null) form.append(key, String(value));
      }
    }
    if (file?.base64 && file?.filename) {
      const blob = new Blob([Buffer.from(file.base64, 'base64')], { type: file.mimeType || 'application/octet-stream' });
      form.append('lampiran', blob, file.filename);
    }

    // Tidak ada retry: pengajuan bisa sudah tersimpan walau respons terlambat.
    const response = await fetch(`${ABSENSI_API_URL}${endpoint}`, {
      method: 'POST',
      headers: { Accept: 'application/json', Authorization: 'Bearer null' },
      body: form,
      signal: AbortSignal.timeout(30000),
    });

    const text = await response.text();
    try {
      return res.status(200).json(JSON.parse(text));
    } catch {
      return res.status(502).json({ error: 'Gagal memproses JSON dari server pusat', text: text.slice(0, 500) });
    }
  } catch (err: any) {
    console.error('Proxy multipart error:', err);
    if (err?.name === 'TimeoutError') {
      return res.status(504).json({ error: 'Server pusat tidak merespons dalam 30 detik. Cek riwayat izin sebelum mengirim ulang.' });
    }
    return res.status(500).json({ error: err?.message || 'Internal server error' });
  }
}
