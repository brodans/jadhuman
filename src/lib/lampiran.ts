/** Alamat, pengambilan, dan pengenalan jenis file lampiran. */

const BASE64_TYPES: [prefix: string, mime: string][] = [
  ['/9j/', 'image/jpeg'],
  ['iVBOR', 'image/png'],
  ['R0lGOD', 'image/gif'],
  ['UklGR', 'image/webp'],
  ['JVBERi', 'application/pdf'],
];

/** Base64 polos (tanpa awalan data:) menjadi data URL. Kosong = bukan base64 yang dikenal. */
function base64ToDataUrl(raw: string): string {
  if (raw.length < 100) return '';
  const type = BASE64_TYPES.find(([prefix]) => raw.startsWith(prefix));
  return type ? `data:${type[1]};base64,${raw.replace(/\s/g, '')}` : '';
}

/** URL lampiran web-new (menu admin). Kosong = tidak ada lampiran. */
export function resolveWebnewLampiranUrl(lampiran: any): string {
  // Sebagian endpoint mengirim lampiran sebagai objek, bukan string.
  const source = lampiran && typeof lampiran === 'object'
    ? (lampiran.url || lampiran.path || lampiran.lampiran || lampiran.file || lampiran.data || '')
    : lampiran;
  const raw = String(source || '').trim();
  if (!raw) return '';
  if (/^(data:|blob:)/i.test(raw)) return raw;
  const inline = base64ToDataUrl(raw);
  if (inline) return inline;
  const absolute = raw.startsWith('//') ? `https:${raw}` : raw;
  return `/api/webnew-file-proxy?${/^https?:/i.test(absolute) ? 'url' : 'path'}=${encodeURIComponent(absolute)}`;
}

/** URL foto/lampiran dari server absensi (log presensi, produktivitas, foto pegawai). Kosong = tidak ada. */
export function resolveFotoUrl(lampiran: unknown): string {
  const raw = String(lampiran || '').trim();
  if (!raw || raw.includes('no_image')) return '';
  if (/^(data:|blob:)/i.test(raw)) return raw;
  const inline = base64ToDataUrl(raw);
  if (inline) return inline;
  if (/^https?:/i.test(raw)) {
    const { hostname, pathname } = URL.canParse(raw) ? new URL(raw) : { hostname: '', pathname: '' };
    // Server foto hanya http; halaman https harus lewat proxy.
    return hostname === '103.109.206.102' ? `/api/proxy-image?path=${encodeURIComponent(decodeURI(pathname))}` : raw;
  }
  return `/api/proxy-image?path=${encodeURIComponent(raw)}`;
}

type LampiranKind = 'image' | 'pdf' | 'docx' | 'text' | 'other';
export type LampiranFile = { blob: Blob; kind: LampiranKind; ext: string };

const KIND_MIME: Record<string, string> = {
  pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp',
  avif: 'image/avif', heic: 'image/heic', svg: 'image/svg+xml', txt: 'text/plain',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  doc: 'application/msword', zip: 'application/zip',
};

/** Kenali file dari isinya: nama dan content-type dari server sering kosong atau salah. */
function detectExt(bytes: Uint8Array): string {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
  if (head.includes('%PDF-')) return 'pdf';
  if (head.startsWith('\xFF\xD8\xFF')) return 'jpg';
  if (head.startsWith('\x89PNG')) return 'png';
  if (head.startsWith('GIF8')) return 'gif';
  if (head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP') return 'webp';
  if (head.startsWith('BM')) return 'bmp';
  if (head.slice(4, 8) === 'ftyp') return /^avi[fs]/.test(head.slice(8, 12)) ? 'avif' : /^(hei|hev|mif1|msf1)/.test(head.slice(8, 12)) ? 'heic' : '';
  if (head.startsWith('\xD0\xCF\x11\xE0')) return 'doc';
  if (head.startsWith('PK\x03\x04')) {
    const names = new TextDecoder('latin1').decode(bytes);
    if (names.includes('word/document.xml')) return 'docx';
    if (names.includes('xl/workbook.xml')) return 'xlsx';
    if (names.includes('ppt/presentation.xml')) return 'pptx';
    return 'zip';
  }
  if (/^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(head)) return 'svg';
  if (bytes.length && !bytes.subarray(0, 4096).includes(0)) {
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      return 'txt';
    } catch { /* bukan teks */ }
  }
  return '';
}

export async function loadLampiran(url: string, token: string | undefined, signal: AbortSignal): Promise<LampiranFile> {
  const response = await fetch(url, { signal, headers: token && url.startsWith('/api/') ? { 'X-Webnew-Token': token } : {} }).catch(error => {
    if (error?.name === 'AbortError') throw error;
    throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet lalu coba lagi.');
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || (response.status === 404 ? 'File lampiran tidak ada di server.' : `Lampiran gagal diambil (HTTP ${response.status}).`));
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.length) throw new Error('File lampiran kosong.');
  const ext = detectExt(bytes);
  const mime = KIND_MIME[ext] || 'application/octet-stream';
  const kind: LampiranKind = mime.startsWith('image/') ? 'image' : ext === 'pdf' || ext === 'docx' ? ext : ext === 'txt' ? 'text' : 'other';
  return { blob: new Blob([bytes], { type: mime }), kind, ext };
}
