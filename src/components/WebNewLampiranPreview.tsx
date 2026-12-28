import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, FileText, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import ImageLightbox from './ui/ImageLightbox';
import { buildWebnewFileProxyUrl } from '../lib/webnewApi';

type WebNewLampiranPreviewItem = { url: string; name: string; isImage: boolean };

function isImageUrl(url: string) {
  return /^(data:image\/|blob:)/i.test(url || '') || /\.(jpg|jpeg|png|gif|webp|bmp)(\?|$)/i.test(url || '');
}

function getExtLabel(nameOrUrl: string) {
  const raw = String(nameOrUrl || '').split('?')[0].split('#')[0];
  const ext = raw.includes('.') ? raw.split('.').pop()?.toUpperCase() || '' : '';
  return ext || 'FILE';
}

function isPdfLike(nameOrUrl: string, contentType?: string) {
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('application/pdf')) return true;
  return /\.pdf(\?|#|$)/i.test(String(nameOrUrl || ''));
}

export default function WebNewLampiranPreview({
  item,
  onClose,
}: {
  item: WebNewLampiranPreviewItem | null;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [blobUrl, setBlobUrl] = useState('');
  const [blobType, setBlobType] = useState('');
  useEffect(() => { setMounted(true); }, []);

  const resolvedUrl = item ? buildWebnewFileProxyUrl(item.url) : '';
  const showImage = !!item && (item.isImage || isImageUrl(item.url) || isImageUrl(resolvedUrl));
  const showDoc = !!item && !showImage;
  const safeItem = item ? { ...item, url: resolvedUrl || item.url } : null;
  const extLabel = getExtLabel(safeItem?.name || safeItem?.url || '');

  useEffect(() => {
    if (!showDoc || !safeItem?.url) return;
    let cancelled = false;
    let objectUrl = '';
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setBlobUrl('');
    setBlobType('');

    (async () => {
      try {
        const res = await fetch(safeItem.url, { signal: controller.signal, credentials: 'same-origin' });
        if (!res.ok) {
          let msg = `HTTP ${res.status}`;
          try {
            const j = await res.clone().json();
            msg = j?.error || j?.message || msg;
          } catch {
            try { const t = await res.clone().text(); if (t) msg = t.slice(0, 180); } catch {}
          }
          throw new Error(msg);
        }
        const rawBlob = await res.blob();
        if (cancelled) return;

        // Deteksi PDF: beberapa server memberi content-type octet-stream.
        let finalBlob = rawBlob;
        const nameLooksPdf = isPdfLike(safeItem.name || safeItem.url, rawBlob.type);
        if (nameLooksPdf && !String(rawBlob.type || '').toLowerCase().includes('pdf')) {
          finalBlob = new Blob([await rawBlob.arrayBuffer()], { type: 'application/pdf' });
        }

        objectUrl = URL.createObjectURL(finalBlob);
        setBlobUrl(objectUrl);
        setBlobType(finalBlob.type || rawBlob.type || '');
        setLoading(false);
      } catch (e: any) {
        if (cancelled || e?.name === 'AbortError') return;
        setError(e?.message || 'Gagal memuat lampiran.');
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [showDoc, safeItem?.url]);

  useEffect(() => {
    if (!showDoc) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showDoc, onClose]);

  useEffect(() => {
    if (!showDoc) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [showDoc]);

  const isPdf = isPdfLike(safeItem?.name || safeItem?.url || '', blobType);
  const downloadName = safeItem?.name || `lampiran.${extLabel.toLowerCase() === 'file' ? 'bin' : extLabel.toLowerCase()}`;

  const docModal = (
    <AnimatePresence>
      {showDoc && safeItem && (
        <div key="doc" className="modal-layer fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px]"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.985, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.985, y: 10 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="relative z-10 flex h-[min(90vh,920px)] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_80px_-24px_rgba(15,23,42,0.45)] dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 ring-1 ring-sky-100 dark:bg-sky-900/30 dark:text-sky-300 dark:ring-sky-800/60">
                  <FileText className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{safeItem.name || 'Lampiran'}</div>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="inline-flex rounded-md bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{extLabel}</span>
                    <span>Pratinjau lampiran</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {blobUrl && (
                  <a
                    href={blobUrl}
                    download={downloadName}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                    title="Unduh"
                  >
                    <Download className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Unduh</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                  aria-label="Tutup"
                  title="Tutup"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="relative min-h-0 flex-1 bg-slate-100 dark:bg-slate-950">
              {loading && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-100/80 dark:bg-slate-950/70">
                  <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-sky-600 dark:border-slate-600 dark:border-t-sky-400" />
                    <span>Memuat pratinjau...</span>
                  </div>
                </div>
              )}

              {!loading && error && (
                <div className="flex h-full items-center justify-center p-6">
                  <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-5 text-center shadow-sm dark:border-rose-900/50 dark:bg-slate-900">
                    <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300">
                      <FileText className="h-5 w-5" />
                    </div>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Lampiran gagal dimuat</p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 break-words">{error}</p>
                    <a href={safeItem.url} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-700">Buka sumber</a>
                  </div>
                </div>
              )}

              {!loading && !error && blobUrl && isPdf && (
                <iframe
                  src={blobUrl}
                  title={safeItem.name || 'Lampiran'}
                  className="h-full w-full border-0 bg-white"
                />
              )}

              {!loading && !error && blobUrl && !isPdf && (
                <div className="flex h-full items-center justify-center p-6">
                  <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-700 dark:bg-slate-900">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300">
                      <FileText className="h-6 w-6" />
                    </div>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{safeItem.name || 'Lampiran'}</p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Pratinjau langsung tidak tersedia untuk tipe file ini. Silakan unduh untuk melihat.</p>
                    <a href={blobUrl} download={downloadName} className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-700">
                      <Download className="h-3.5 w-3.5" /> Unduh Lampiran
                    </a>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      {showImage && safeItem && (
        <ImageLightbox key="img" src={safeItem.url} title={safeItem.name || 'Lampiran'} onClose={onClose} />
      )}
      {mounted && showDoc ? createPortal(docModal, document.body) : null}
    </>
  );
}
