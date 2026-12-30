import { useEffect, useRef, useState } from 'react';

export default function DocxPages({ blob, width, onReady, onError }: {
  blob: Blob;
  width: number;
  onReady: () => void;
  onError: (message: string) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [pageWidth, setPageWidth] = useState(0);
  const callbacks = useRef({ onReady, onError });
  callbacks.current = { onReady, onError };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { renderAsync } = await import('docx-preview');
      const host = document.createElement('div');
      await renderAsync(blob, host, host, { inWrapper: false, renderAltChunks: false });
      if (cancelled || !hostRef.current) return;
      // Tautan berasal dari dokumen orang lain: hanya alamat web biasa yang boleh dibuka.
      host.querySelectorAll('a').forEach(link => {
        if (!/^(https?:|mailto:)/i.test(link.getAttribute('href') || '')) link.removeAttribute('href');
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      });
      hostRef.current.replaceChildren(host);
      setPageWidth(host.querySelector('section')?.offsetWidth || 794);
      callbacks.current.onReady();
    })().catch(() => { if (!cancelled) callbacks.current.onError('Dokumen Word tidak bisa ditampilkan. Unduh untuk membukanya.'); });
    return () => { cancelled = true; };
  }, [blob]);

  return <div ref={hostRef} className="docx-pages mx-auto text-black" style={{ zoom: pageWidth ? width / pageWidth : 1, width: pageWidth || undefined }} />;
}
