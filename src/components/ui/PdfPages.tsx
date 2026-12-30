import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';

/** pdf.js diunduh hanya saat ada PDF yang dibuka. Bawaan browser tidak dipakai: Chrome Android tidak bisa menampilkan PDF di dalam halaman. */
async function openPdf(blob: Blob) {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs.getDocument({
    data: new Uint8Array(await blob.arrayBuffer()),
    wasmUrl: '/pdfjs/wasm/',
    standardFontDataUrl: '/pdfjs/standard_fonts/',
  });
}

function PdfPage({ pdf, number, width }: { pdf: PDFDocumentProxy; number: number; width: number }) {
  const holderRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ratio, setRatio] = useState(1.414);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: '600px 0px' });
    if (holderRef.current) observer.observe(holderRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!visible || !canvas || !width) return;
    let cancelled = false;
    let task: RenderTask | undefined;
    (async () => {
      const page = await pdf.getPage(number);
      if (cancelled) return;
      const base = page.getViewport({ scale: 1 });
      setRatio(base.height / base.width);
      const density = Math.min(window.devicePixelRatio || 1, 2);
      // Batas ukuran kanvas agar HP dengan memori kecil tidak gagal menggambar.
      const viewport = page.getViewport({ scale: Math.min((width * density) / base.width, 3000 / Math.max(base.width, base.height)) });
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      task = page.render({ canvas, viewport });
      await task.promise;
    })().catch(error => { if (!cancelled) console.warn('[pdf] Halaman gagal digambar:', error?.message || error); });
    return () => {
      cancelled = true;
      task?.cancel();
      canvas.width = 0;
    };
  }, [pdf, number, width, visible]);

  return (
    <div ref={holderRef} className="mx-auto overflow-hidden rounded-md bg-white shadow-[0_2px_14px_rgba(3,35,70,0.18)]" style={{ width, height: width * ratio }}>
      <canvas ref={canvasRef} data-pdf-page={number} className="block h-full w-full" />
    </div>
  );
}

export default function PdfPages({ blob, width, onReady, onError }: {
  blob: Blob;
  width: number;
  onReady: (pages: number) => void;
  onError: (message: string) => void;
}) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const callbacks = useRef({ onReady, onError });
  callbacks.current = { onReady, onError };

  useEffect(() => {
    let cancelled = false;
    let close: (() => void) | undefined;
    (async () => {
      const task = await openPdf(blob);
      close = () => void task.destroy();
      if (cancelled) return close();
      const document = await task.promise;
      if (cancelled) return;
      setPdf(document);
      callbacks.current.onReady(document.numPages);
    })().catch(error => {
      if (cancelled) return;
      callbacks.current.onError(error?.name === 'PasswordException' ? 'PDF ini dikunci dengan kata sandi. Unduh untuk membukanya.' : 'PDF tidak bisa ditampilkan. Unduh untuk membukanya.');
    });
    return () => { cancelled = true; close?.(); };
  }, [blob]);

  if (!pdf) return null;
  return (
    <div className="space-y-3">
      {Array.from({ length: pdf.numPages }, (_, i) => <PdfPage key={i} pdf={pdf} number={i + 1} width={width} />)}
    </div>
  );
}
