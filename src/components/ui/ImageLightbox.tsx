import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import LampiranViewer from './LampiranViewer';
import { X, Download, ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';

interface ImageItem {
  src: string;
  title: string;
}

interface ImageLightboxProps {
  src: string;
  title: string;
  onClose: () => void;
  images?: ImageItem[];
  currentIndex?: number;
}

/** Preload single image into browser cache */
function preloadImage(url: string): HTMLImageElement {
  const img = new Image();
  img.src = url;
  img.referrerPolicy = 'no-referrer';
  return img;
}

export default function ImageLightbox({
  src,
  title,
  onClose,
  images,
  currentIndex,
}: ImageLightboxProps) {
  const [isMounted, setIsMounted] = useState(false);
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [localIndex, setLocalIndex] = useState<number>(currentIndex ?? -1);
  const [isImgLoading, setIsImgLoading] = useState(true);
  const [isDownloading, setIsDownloading] = useState(false);
  // Lampiran yang ternyata bukan gambar (mis. PDF), atau gagal dimuat, dibuka di penampil lampiran.
  const [failedSrc, setFailedSrc] = useState('');

  const imgRef = useRef<HTMLImageElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const preloadedImgsRef = useRef<HTMLImageElement[]>([]);

  // Gesture refs
  const initialDistance = useRef<number | null>(null);
  const initialScale = useRef<number>(1);
  const lastTouchTime = useRef<number>(0);

  // SSR Guard
  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Synchronize localIndex with props
  useEffect(() => {
    if (currentIndex !== undefined) {
      setLocalIndex(currentIndex);
    } else if (images && src) {
      const idx = images.findIndex((img) => img.src === src);
      if (idx !== -1) setLocalIndex(idx);
    }
  }, [src, currentIndex, images]);

  const hasMultiple = Boolean(images && images.length > 1);

  const currentSrc =
    hasMultiple && images && localIndex >= 0 && localIndex < images.length
      ? images[localIndex].src
      : src;

  const currentTitle =
    hasMultiple && images && localIndex >= 0 && localIndex < images.length
      ? images[localIndex].title
      : title;

  const handlePrev = useCallback(() => {
    if (!hasMultiple || !images) return;
    setLocalIndex((prev) => (prev > 0 ? prev - 1 : images.length - 1));
  }, [hasMultiple, images]);

  const handleNext = useCallback(() => {
    if (!hasMultiple || !images) return;
    setLocalIndex((prev) => (prev < images.length - 1 ? prev + 1 : 0));
  }, [hasMultiple, images]);

  const zoomIn = useCallback(() => {
    setScale((s) => Math.min(4, +(s + 0.25).toFixed(2)));
  }, []);
  const zoomOut = useCallback(() => {
    setScale((s) => {
      const next = Math.max(1, +(s - 0.25).toFixed(2));
      if (next === 1) setPosition({ x: 0, y: 0 });
      return next;
    });
  }, []);
  const resetZoom = useCallback(() => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
  }, []);

  // Reset viewport state when current image changes
  useEffect(() => {
    setIsImgLoading(true);
    setScale(1);
    setPosition({ x: 0, y: 0 });

    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setIsImgLoading(false);
    }
  }, [currentSrc]);

  // Preload adjacent images
  useEffect(() => {
    if (!hasMultiple || !images) return;

    const prevIdx = localIndex > 0 ? localIndex - 1 : images.length - 1;
    const nextIdx = localIndex < images.length - 1 ? localIndex + 1 : 0;

    const toPreload: string[] = [];
    if (images[prevIdx]?.src) toPreload.push(images[prevIdx].src);
    if (images[nextIdx]?.src && images[nextIdx].src !== images[prevIdx]?.src) {
      toPreload.push(images[nextIdx].src);
    }

    preloadedImgsRef.current = toPreload.map(preloadImage);
  }, [localIndex, images, hasMultiple]);

  // Prevent background scroll and pull-to-refresh
  useEffect(() => {
    const originalBodyOverscroll = document.body.style.overscrollBehaviorY;
    const originalHtmlOverscroll = document.documentElement.style.overscrollBehaviorY;
    const originalBodyOverflow = document.body.style.overflow;
    const originalHtmlOverflow = document.documentElement.style.overflow;

    document.body.style.overscrollBehaviorY = 'contain';
    document.documentElement.style.overscrollBehaviorY = 'contain';
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    return () => {
      document.body.style.overscrollBehaviorY = originalBodyOverscroll;
      document.documentElement.style.overscrollBehaviorY = originalHtmlOverscroll;
      document.body.style.overflow = originalBodyOverflow;
      document.documentElement.style.overflow = originalHtmlOverflow;
    };
  }, []);

  // Keyboard Navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && hasMultiple) handlePrev();
      else if (e.key === 'ArrowRight' && hasMultiple) handleNext();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, hasMultiple, handlePrev, handleNext]);

  // Global Mouse Drag Handlers (Prevents cursor loss outside viewport)
  useEffect(() => {
    if (!isDragging) return;

    const handleWindowMouseMove = (e: MouseEvent) => {
      setPosition({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y,
      });
    };

    const handleWindowMouseUp = () => {
      setIsDragging(false);
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
    };
  }, [isDragging, dragStart]);

  // Non-passive Touch Gestures Handler (Pinch-to-zoom & Pan)
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const handleTouchStartNative = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        setIsDragging(false);
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        initialDistance.current = dist;
        initialScale.current = scale;
      } else if (e.touches.length === 1) {
        const now = Date.now();
        if (now - lastTouchTime.current < 300) {
          // Double Tap
          if (scale > 1) {
            setScale(1);
            setPosition({ x: 0, y: 0 });
          } else {
            setScale(2.5);
          }
          lastTouchTime.current = 0;
          return;
        }
        lastTouchTime.current = now;

        if (scale > 1) {
          setIsDragging(true);
          const touch = e.touches[0];
          setDragStart({ x: touch.clientX - position.x, y: touch.clientY - position.y });
        }
      }
    };

    const handleTouchMoveNative = (e: TouchEvent) => {
      if (e.touches.length === 2 && initialDistance.current !== null) {
        e.preventDefault(); // Prevents native page zoom
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const nextScale = (dist / initialDistance.current) * initialScale.current;
        setScale(Math.max(1, Math.min(nextScale, 4)));
      } else if (e.touches.length === 1 && isDragging && scale > 1) {
        e.preventDefault();
        const touch = e.touches[0];
        setPosition({
          x: touch.clientX - dragStart.x,
          y: touch.clientY - dragStart.y,
        });
      }
    };

    const handleTouchEndNative = () => {
      setIsDragging(false);
      initialDistance.current = null;
    };

    stage.addEventListener('touchstart', handleTouchStartNative, { passive: false });
    stage.addEventListener('touchmove', handleTouchMoveNative, { passive: false });
    stage.addEventListener('touchend', handleTouchEndNative);

    return () => {
      stage.removeEventListener('touchstart', handleTouchStartNative);
      stage.removeEventListener('touchmove', handleTouchMoveNative);
      stage.removeEventListener('touchend', handleTouchEndNative);
    };
  }, [scale, position, isDragging, dragStart]);

  // Mouse wheel zoom
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.2 : -0.2;
      setScale((s) => {
        const next = Math.max(1, Math.min(4, +(s + delta).toFixed(2)));
        if (next === 1) setPosition({ x: 0, y: 0 });
        return next;
      });
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, []);

  const handleDownload = async () => {
    if (isDownloading) return;
    const filename = `${(currentTitle || 'foto').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'foto'}.jpg`;
    const trigger = (href: string) => {
      const a = document.createElement('a');
      a.href = href;
      a.download = filename;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    };
    setIsDownloading(true);
    try {
      if (currentSrc.startsWith('data:')) {
        trigger(currentSrc);
        return;
      }

      // 1) Try fetch -> blob (best for download naming)
      try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 20000);
        const response = await fetch(currentSrc, { signal: controller.signal, cache: 'force-cache' });
        window.clearTimeout(timer);
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const blob = await response.blob();
        const blobUrl = URL.createObjectURL(blob);
        trigger(blobUrl);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
        return;
      } catch {
        // continue to canvas/fallback
      }

      // 2) Try canvas from the already-loaded image element
      const img = imgRef.current;
      if (img && img.complete && img.naturalWidth > 0) {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0);
            const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.95));
            if (blob) {
              const blobUrl = URL.createObjectURL(blob);
              trigger(blobUrl);
              setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
              return;
            }
          }
        } catch {
          // tainted canvas / other error
        }
      }

      // 3) Last resort: open direct URL (still lets user save manually)
      const a = document.createElement('a');
      a.href = currentSrc;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (scale <= 1) return;
    e.preventDefault();
    setIsDragging(true);
    setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
  };

  const handleImageClick = (e: React.MouseEvent) => {
    if (e.detail === 2) {
      if (scale > 1) {
        setScale(1);
        setPosition({ x: 0, y: 0 });
      } else {
        setScale(2.5);
      }
    }
  };

  if (!isMounted) return null;
  if (failedSrc && failedSrc === currentSrc) return <LampiranViewer item={{ url: currentSrc, name: currentTitle || 'Lampiran' }} onClose={onClose} />;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={currentTitle || 'Pratinjau Foto'}
      className="modal-layer fixed inset-0 z-[9999] flex flex-col items-center justify-between bg-slate-950/95 backdrop-blur-md p-4 transition-all duration-300 select-none animate-in fade-in touch-none overscroll-contain"
    >
      {/* Top Header */}
      <div className="w-full max-w-4xl flex items-center justify-between z-10 py-3 border-b border-slate-800/60 shrink-0">
        <div className="text-slate-100 font-semibold text-sm md:text-base line-clamp-1 pr-4 flex items-center gap-2">
          <span>{currentTitle || 'Pratinjau Foto'}</span>
          {hasMultiple && images && (
            <span className="text-xs bg-slate-800 text-slate-300 px-2.5 py-0.5 rounded-full border border-slate-700 font-mono shrink-0">
              {localIndex + 1} / {images.length}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            onClick={zoomOut}
            className="text-slate-300 hover:text-white transition-colors p-2 sm:p-2.5 bg-slate-900/60 hover:bg-slate-800 rounded-full cursor-pointer shadow-lg outline-none ring-2 ring-transparent focus:ring-blue-500 disabled:opacity-40"
            title="Perkecil"
            aria-label="Perkecil"
            disabled={scale <= 1}
          >
            <ZoomOut className="w-4 h-4 md:w-5 md:h-5" />
          </button>
          <button
            onClick={resetZoom}
            className="text-slate-300 hover:text-white transition-colors px-2 py-2 sm:px-2.5 bg-slate-900/60 hover:bg-slate-800 rounded-full cursor-pointer shadow-lg outline-none ring-2 ring-transparent focus:ring-blue-500 text-[10px] sm:text-xs font-semibold min-w-[44px] tabular-nums"
            title="Reset zoom"
            aria-label="Reset zoom"
          >
            {Math.round(scale * 100)}%
          </button>
          <button
            onClick={zoomIn}
            className="text-slate-300 hover:text-white transition-colors p-2 sm:p-2.5 bg-slate-900/60 hover:bg-slate-800 rounded-full cursor-pointer shadow-lg outline-none ring-2 ring-transparent focus:ring-blue-500 disabled:opacity-40"
            title="Perbesar"
            aria-label="Perbesar"
            disabled={scale >= 4}
          >
            <ZoomIn className="w-4 h-4 md:w-5 md:h-5" />
          </button>

          <button
            onClick={handleDownload}
            disabled={isDownloading}
            className="text-blue-400 hover:text-blue-300 transition-colors p-2 sm:p-2.5 bg-slate-900/60 hover:bg-slate-800 rounded-full cursor-pointer shadow-lg outline-none ring-2 ring-transparent focus:ring-blue-500 flex items-center gap-1.5 text-xs font-semibold disabled:opacity-60 disabled:cursor-wait"
            title="Unduh Foto"
            id="lightbox_download"
          >
            {isDownloading ? <div className="w-4 h-4 md:w-5 md:h-5 border-2 border-blue-300/40 border-t-blue-400 rounded-full animate-spin" /> : <Download className="w-4 h-4 md:w-5 md:h-5" />}
            <span className="hidden sm:inline">{isDownloading ? 'Mengunduh...' : 'Unduh'}</span>
          </button>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors p-2 sm:p-2.5 bg-slate-900/60 hover:bg-slate-800 rounded-full cursor-pointer shadow-lg outline-none ring-2 ring-transparent focus:ring-blue-500"
            title="Tutup"
            id="close_lightbox_btn"
          >
            <X className="w-4 h-4 md:w-5 md:h-5" />
          </button>
        </div>
      </div>

      {/* Main Stage */}
      <div
        ref={stageRef}
        className="flex-1 w-full max-w-4xl flex items-center justify-center relative overflow-hidden my-4 rounded-xl border border-slate-800/40 bg-slate-900/20"
        onMouseDown={handleMouseDown}
        style={{ cursor: scale > 1 ? (isDragging ? 'grabbing' : 'grab') : 'default' }}
      >
        {/* Navigation Arrows */}
        {hasMultiple && (
          <>
            <button
              onClick={(e) => {
                e.stopPropagation();
                handlePrev();
              }}
              className="absolute left-4 top-1/2 -translate-y-1/2 z-30 p-3 rounded-full bg-slate-950/70 hover:bg-slate-900 text-slate-200 border border-slate-700 hover:text-white transition-all cursor-pointer shadow-lg hover:scale-105 active:scale-95 flex items-center justify-center outline-none ring-2 ring-transparent focus:ring-blue-500"
              title="Foto Sebelumnya"
              id="lightbox_prev_btn"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <button
              onClick={(e) => {
                e.stopPropagation();
                handleNext();
              }}
              className="absolute right-4 top-1/2 -translate-y-1/2 z-30 p-3 rounded-full bg-slate-950/70 hover:bg-slate-900 text-slate-200 border border-slate-700 hover:text-white transition-all cursor-pointer shadow-lg hover:scale-105 active:scale-95 flex items-center justify-center outline-none ring-2 ring-transparent focus:ring-blue-500"
              title="Foto Berikutnya"
              id="lightbox_next_btn"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </>
        )}

        {/* Loading Spinner */}
        {isImgLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/20 z-10 pointer-events-none">
            <div className="w-10 h-10 rounded-full border-4 border-slate-700/50 border-t-blue-500 animate-spin" />
          </div>
        )}

        <div
          className={`transition-transform duration-100 ease-out flex items-center justify-center transition-opacity duration-300 ${
            isImgLoading ? 'opacity-40' : 'opacity-100'
          }`}
          style={{
            transform: `translate(${position.x}px, ${position.y}px) scale(${scale})`,
          }}
          onClick={handleImageClick}
        >
          <img
            ref={imgRef}
            src={currentSrc}
            alt={currentTitle}
            onLoad={() => setIsImgLoading(false)}
            onError={() => setFailedSrc(currentSrc)}
            className="max-w-[90vw] max-h-[75vh] object-contain rounded-md shadow-2xl pointer-events-none"
            referrerPolicy="no-referrer"
          />
        </div>
      </div>
    </div>,
    document.body
  );
}
