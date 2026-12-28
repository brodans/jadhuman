import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText, X } from 'lucide-react';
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

export default function WebNewLampiranPreview({
  item,
  onClose,
}: {
  item: WebNewLampiranPreviewItem | null;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => { setMounted(true); }, []);

  const resolvedUrl = item ? buildWebnewFileProxyUrl(item.url) : '';
  const showImage = !!item && (item.isImage || isImageUrl(item.url) || isImageUrl(resolvedUrl));
  const showDoc = !!item && !showImage;
  const safeItem = item ? { ...item, url: resolvedUrl || item.url } : null;
  const extLabel = getExtLabel(safeItem?.name || safeItem?.url || '');

  useEffect(() => {
    if (!showDoc) return;
    setLoading(true);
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
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                aria-label="Tutup"
                title="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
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
              <iframe
                src={safeItem.url}
                title={safeItem.name || 'Lampiran'}
                className="h-full w-full border-0 bg-white"
                onLoad={() => setLoading(false)}
                onError={() => setLoading(false)}
              />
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
