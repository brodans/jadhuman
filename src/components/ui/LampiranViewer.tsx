import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Download, FileText, Loader2, RotateCw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useBackButton } from '../../hooks/useBackButton';
import { loadLampiran, type LampiranFile } from '../../lib/lampiran';
import DocxPages from './DocxPages';
import PdfPages from './PdfPages';

export type LampiranItem = { url: string; name: string; token?: string };

const ZOOMS = [1, 1.25, 1.5, 2, 2.5, 3, 4];

/** Penampil lampiran untuk semua menu: gambar, PDF, Word (.docx), dan teks. Jenis lain bisa diunduh. */
export default function LampiranViewer({ item, onClose }: { item: LampiranItem | null; onClose: () => void }) {
  if (!item) return null;
  return createPortal(<Viewer key={item.url} item={item} onClose={onClose} />, document.body);
}

function Viewer({ item, onClose }: { item: LampiranItem; onClose: () => void }) {
  const [file, setFile] = useState<LampiranFile | null>(null);
  const [fileUrl, setFileUrl] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [pages, setPages] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [zoom, setZoom] = useState(0);
  const [stageWidth, setStageWidth] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useBackButton(() => { onClose(); return true; }, true);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = '';
    setFile(null); setFileUrl(''); setError(''); setReady(false); setPages(0); setZoom(0);
    loadLampiran(item.url, item.token, controller.signal).then(async loaded => {
      const content = loaded.kind === 'text' ? await loaded.blob.text() : '';
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(loaded.blob);
      setFileUrl(objectUrl);
      setText(content);
      setFile(loaded);
      if (loaded.kind === 'text' || loaded.kind === 'other') setReady(true);
    }).catch(e => { if (!controller.signal.aborted) setError(e?.message || 'Lampiran gagal dimuat.'); });
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [item.url, item.token, attempt]);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); } };
    dialogRef.current?.focus();
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey, true);
    const observer = new ResizeObserver(([entry]) => setStageWidth(Math.floor(entry.contentRect.width)));
    if (stageRef.current) observer.observe(stageRef.current);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKey, true);
      observer.disconnect();
      previousFocus?.focus?.();
    };
  }, []);

  const ext = file?.ext || '';
  const baseName = item.name.trim() || 'Lampiran';
  const downloadName = ext && !new RegExp(`\\.(${ext}${ext === 'jpg' ? '|jpeg' : ''})$`, 'i').test(baseName) ? `${baseName}.${ext}` : baseName;
  const scale = ZOOMS[zoom];
  const contentWidth = Math.floor(Math.min(stageWidth, 900) * scale);
  const canZoom = ready && !error && file && ['image', 'pdf', 'docx'].includes(file.kind);
  const toolButton = 'grid size-10 shrink-0 place-items-center rounded-lg text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)] disabled:opacity-35 disabled:hover:bg-transparent';

  return (
    <div className="modal-layer fixed inset-0 z-[9999] flex items-center justify-center sm:p-5">
      <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-[3px]" onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={baseName}
        tabIndex={-1}
        className="relative flex h-[100dvh] w-full max-w-5xl flex-col overflow-hidden bg-[var(--app-card)] text-[var(--app-fg)] outline-none sm:h-[min(92dvh,960px)] sm:rounded-2xl sm:border sm:border-[var(--app-border)] sm:shadow-[0_24px_80px_-24px_rgba(3,35,70,0.6)]"
      >
        <div className="flex items-center gap-1 border-b border-[var(--app-border)] py-2 pl-4 pr-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
          <div className="mr-2 min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{baseName}</p>
            {file && <p className="text-xs text-[var(--app-muted-fg)]">{[ext.toUpperCase() || 'File', pages > 0 && `${pages} halaman`].filter(Boolean).join(', ')}</p>}
          </div>
          {canZoom && (
            <>
              <button type="button" className={toolButton} disabled={zoom === 0} onClick={() => setZoom(z => z - 1)} aria-label="Perkecil"><ZoomOut className="size-[18px]" /></button>
              <button type="button" className={toolButton} disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(z => z + 1)} aria-label="Perbesar"><ZoomIn className="size-[18px]" /></button>
            </>
          )}
          {fileUrl && <a href={fileUrl} download={downloadName} className={toolButton} aria-label="Unduh lampiran"><Download className="size-[18px]" /></a>}
          <button type="button" className={toolButton} onClick={onClose} aria-label="Tutup"><X className="size-5" /></button>
        </div>

        <div className="relative min-h-0 flex-1 bg-[var(--app-canvas)]">
          <div className="absolute inset-0 overflow-auto overscroll-contain p-3 [touch-action:pan-x_pan-y] sm:p-5">
            <div ref={stageRef} className="min-h-full">
              {!error && file && stageWidth > 0 && (
                <>
                  {file.kind === 'image' && (
                    <img
                      src={fileUrl}
                      alt={baseName}
                      onLoad={() => setReady(true)}
                      onError={() => setError(`Browser ini tidak bisa menampilkan gambar ${ext.toUpperCase()}. Unduh untuk membukanya.`)}
                      onDoubleClick={() => setZoom(z => (z ? 0 : 3))}
                      className="mx-auto block rounded-md object-contain"
                      style={scale === 1 ? { maxWidth: '100%', maxHeight: 'calc(min(92dvh, 960px) - 110px)' } : { width: contentWidth, maxWidth: 'none' }}
                    />
                  )}
                  {file.kind === 'pdf' && <PdfPages blob={file.blob} width={contentWidth} onReady={count => { setPages(count); setReady(true); }} onError={setError} />}
                  {file.kind === 'docx' && <DocxPages blob={file.blob} width={contentWidth} onReady={() => setReady(true)} onError={setError} />}
                  {file.kind === 'text' && <pre className="whitespace-pre-wrap break-words rounded-lg border border-[var(--app-border)] bg-[var(--app-card)] p-4 font-mono text-[13px] leading-relaxed">{text}</pre>}
                  {file.kind === 'other' && <ViewerNotice icon={<FileText className="size-6" />} title="Jenis file ini tidak bisa ditampilkan" message="Unduh filenya untuk dibuka dengan aplikasi yang sesuai." />}
                </>
              )}
              {error && (
                <ViewerNotice tone="error" icon={<AlertCircle className="size-6" />} title="Lampiran belum bisa ditampilkan" message={error}>
                  {!file && (
                    <button type="button" onClick={() => setAttempt(n => n + 1)} className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-sky-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-sky-700">
                      <RotateCw className="size-4" /> Coba lagi
                    </button>
                  )}
                </ViewerNotice>
              )}
              {(file?.kind === 'other' || (error && fileUrl)) && (
                <div className="text-center">
                  <a href={fileUrl} download={downloadName} className="inline-flex h-11 items-center gap-2 rounded-xl bg-sky-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-sky-700">
                    <Download className="size-4" /> Unduh file
                  </a>
                </div>
              )}
            </div>
          </div>
          {!ready && !error && (
            <div role="status" className="absolute inset-0 flex items-center justify-center gap-3 bg-[var(--app-canvas)] text-sm font-medium text-[var(--app-muted-fg)]">
              <Loader2 className="size-5 animate-spin text-[var(--app-primary)]" /> Membuka lampiran...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ViewerNotice({ icon, title, message, tone, children }: { icon: React.ReactNode; title: string; message: string; tone?: 'error'; children?: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-sm px-4 pb-5 pt-[14vh] text-center">
      <div className={`mx-auto mb-4 grid size-14 place-items-center rounded-2xl ${tone === 'error' ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' : 'bg-[var(--app-accent)] text-[var(--app-primary)]'}`}>{icon}</div>
      <p className="text-base font-bold">{title}</p>
      <p className="mt-1.5 text-sm leading-relaxed text-[var(--app-muted-fg)]">{message}</p>
      {children}
    </div>
  );
}
