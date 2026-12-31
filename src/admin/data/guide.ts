import { adminApi } from '../lib/api';
import { attachmentSources, fetchAttachment } from '../lib/lampiran';
import type { IconName } from './icons';
import type { Row } from '../types';

export const GUIDE = '/system/panduan';
export type GuideFile = { id?: unknown; namaBerkas: string; pathBerkas: string; tipeBerkas?: string; ukuran?: number };
export type LinkKind = 'YOUTUBE' | 'DRIVE' | 'TAUTAN';
export type GuideLink = { id?: unknown; jenis: LinkKind; judul: string; url: string };

const ALLOWED = new Set(['P', 'BR', 'DIV', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'UL', 'OL', 'LI', 'H1', 'H2', 'H3', 'H4', 'BLOCKQUOTE', 'CODE', 'PRE', 'A']);
const DROPPED = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'INPUT', 'BUTTON', 'SELECT', 'TEXTAREA', 'SVG', 'MATH', 'TEMPLATE', 'NOSCRIPT', 'LINK', 'META']);

export function isSafeLink(value: string) {
  const link = value.trim().toLowerCase();
  // eslint-disable-next-line no-control-regex
  if (!link || /[\u0000-\u001f\u007f]/.test(link) || link.startsWith('//') || link.startsWith('/\\')) return false;
  return ['http://', 'https://', 'mailto:', '/'].some(prefix => link.startsWith(prefix));
}
function copyNode(node: Node, target: Node) {
  if (node.nodeType === Node.TEXT_NODE) { target.appendChild(document.createTextNode(node.textContent || '')); return; }
  if (!(node instanceof HTMLElement) && node.nodeType !== Node.ELEMENT_NODE) return;
  const element = node as Element;
  const tag = element.tagName.toUpperCase();
  if (DROPPED.has(tag)) return;
  let next = target;
  if (ALLOWED.has(tag)) {
    // Elemen dibuat baru tanpa atribut, sehingga handler dan gaya dari luar tidak pernah ikut.
    const clean = document.createElement(tag.toLowerCase());
    const href = tag === 'A' ? (element.getAttribute('href') || '').trim() : '';
    if (href && isSafeLink(href)) { clean.setAttribute('href', href); clean.setAttribute('target', '_blank'); clean.setAttribute('rel', 'noopener noreferrer'); }
    target.appendChild(clean);
    next = clean;
  }
  element.childNodes.forEach(child => copyNode(child, next));
}
/** Sisakan format teks yang diizinkan saja; dipakai saat menampilkan maupun menyimpan. */
export function sanitizeHtml(html: string): string {
  if (!html) return '';
  const parsed = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const box = document.createElement('div');
  parsed.body.childNodes.forEach(child => copyNode(child, box));
  return box.innerHTML.trim();
}
export const plainText = (html: string) => (new DOMParser().parseFromString(sanitizeHtml(html), 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim();

const youtubeId = (url: string) => url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/)?.[1] || '';
export const youtubeEmbed = (url: string) => { const id = youtubeId(url); return id ? `https://www.youtube-nocookie.com/embed/${id}` : ''; };
export const youtubeThumb = (url: string) => { const id = youtubeId(url); return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : ''; };
export const linkKind = (url: string): LinkKind => youtubeId(url) ? 'YOUTUBE' : /drive\.google\.com|docs\.google\.com/i.test(url) ? 'DRIVE' : 'TAUTAN';
export const normalizeUrl = (value: string) => { const url = value.trim(); return !url || /^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`; };

const FILE_LOOKS: [RegExp, IconName, string][] = [
  [/\.pdf$/i, 'file-pdf-box', 'text-rose-500'], [/\.docx?$/i, 'file-word-box', 'text-blue-500'], [/\.(xlsx?|csv)$/i, 'file-excel-box', 'text-emerald-500'],
  [/\.pptx?$/i, 'file-powerpoint-box', 'text-amber-500'], [/\.(png|jpe?g|gif|webp)$/i, 'file-image', 'text-violet-500'],
];
export const fileLook = (name: string): [IconName, string] => { const found = FILE_LOOKS.find(([pattern]) => pattern.test(name)); return found ? [found[1], found[2]] : ['file-document-outline', 'text-slate-400']; };

/** Masa tayang dibandingkan dengan hari ini. */
export function airing(start: unknown, end: unknown): 'belum' | 'aktif' | 'lewat' {
  const now = new Date().toISOString().slice(0, 10);
  const from = String(start || '').slice(0, 10);
  const until = String(end || '').slice(0, 10);
  return from && now < from ? 'belum' : until && now > until ? 'lewat' : 'aktif';
}

export const listOf = <T,>(value: unknown) => Array.isArray(value) ? value as T[] : [];
export const markSeen = (id: string) => { adminApi({ path: `${GUIDE}/${id}/dilihat`, method: 'PUT', payload: {} }).catch(() => undefined); };
export const setGuideStatus = (id: unknown, status: string) => adminApi({ path: `${GUIDE}/${String(id)}/status`, method: 'PUT', payload: { status } satisfies Row });

/** Buka berkas: gambar dan PDF di tab baru, dokumen kantor diunduh dengan nama aslinya. */
export async function openGuideFile(file: GuideFile) {
  const tab = /\.(pdf|png|jpe?g|gif|webp)$/i.test(file.namaBerkas) ? window.open('', '_blank') : null;
  try {
    const { url } = await fetchAttachment(attachmentSources(file.pathBerkas), new AbortController().signal);
    if (tab) tab.location.href = url;
    else Object.assign(document.createElement('a'), { href: url, download: file.namaBerkas }).click();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (error) { tab?.close(); throw error; }
}
