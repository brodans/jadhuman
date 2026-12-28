import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import ImageLightbox from './ui/ImageLightbox';
import { buildWebnewFileProxyUrl } from '../lib/webnewApi';

type WebNewLampiranPreviewItem = { url: string; name: string; isImage: boolean };

function isImageUrl(url: string) {
  return /^(data:image\/|blob:)/i.test(url || '') || /\.(jpg|jpeg|png|gif|webp|bmp)(\?|$)/i.test(url || '');
}

export default function WebNewLampiranPreview({
  item,
  onClose,
}: {
  item: WebNewLampiranPreviewItem | null;
  onClose: () => void;
}) {
  const resolvedUrl = item ? buildWebnewFileProxyUrl(item.url) : '';
  const showImage = !!item && (item.isImage || isImageUrl(item.url) || isImageUrl(resolvedUrl));
  const showDoc = !!item && !showImage;
  const safeItem = item ? { ...item, url: resolvedUrl || item.url } : null;
  return (
    <AnimatePresence>
      {showImage && safeItem && (
        <ImageLightbox key="img" src={safeItem.url} title={safeItem.name || 'Lampiran'} onClose={onClose} />
      )}
      {showDoc && safeItem && (
        <div key="doc" className="modal-layer fixed inset-0 z-[160] flex items-center justify-center p-3 sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            className="relative z-10 w-full max-w-5xl h-[88vh] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl flex flex-col"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700 px-4 py-3 bg-slate-50 dark:bg-slate-800/80">
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{safeItem.name || 'Lampiran'}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Pratinjau lampiran</div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 transition-colors shrink-0"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 bg-slate-100 dark:bg-slate-950">
              <iframe
                src={safeItem.url}
                title={safeItem.name || 'Lampiran'}
                className="w-full h-full border-0 bg-white"
              />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
