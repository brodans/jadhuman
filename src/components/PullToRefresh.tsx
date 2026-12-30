import React, { useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

type Props = {
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  /** Selector for the scroll container to check scrollTop. Falls back to window. */
  scrollSelector?: string;
  /** Letak penanda: di bawah area ini (bawaan), atau turun dari tepi atas layar. */
  indicator?: 'below' | 'top';
};

/**
 * Pull-to-refresh yang HANYA terpicu bila gesture dimulai dari area ini (topbar).
 * Pasang sebagai wrapper pada header/topbar, bukan pada konten scroll.
 */
export default function PullToRefresh({ children, className = '', disabled = false, scrollSelector = '[data-ptr-scroll]', indicator = 'below' }: Props) {
  const startY = useRef(0);
  const startX = useRef(0);
  const pulling = useRef(false);
  const armed = useRef(false);
  const [distance, setDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const threshold = 64;
  const maxPull = 88;

  const isMobile = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches;

  const getScrollTop = () => {
    if (typeof document === 'undefined') return 0;
    const el = scrollSelector ? document.querySelector<HTMLElement>(scrollSelector) : null;
    if (el) return el.scrollTop;
    return window.scrollY || document.documentElement.scrollTop || 0;
  };

  const onTouchStart = (e: React.TouchEvent) => {
    if (disabled || refreshing || !isMobile()) return;
    if (getScrollTop() > 2) return;
    const t = e.touches[0];
    startY.current = t.clientY;
    startX.current = t.clientX;
    pulling.current = true;
    armed.current = false;
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (!pulling.current || refreshing || disabled) return;
    const t = e.touches[0];
    const dy = t.clientY - startY.current;
    const dx = t.clientX - startX.current;

    if (!armed.current) {
      // Jangan ambil alih gesture horizontal / swipe
      if (Math.abs(dx) > Math.abs(dy) || dy <= 6) {
        if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 6) pulling.current = false;
        return;
      }
      // Hanya saat konten benar-benar di atas
      if (getScrollTop() > 2) { pulling.current = false; return; }
      armed.current = true;
    }

    if (dy <= 0) { setDistance(0); return; }
    // resistensi agar terasa ringan & tidak "narik" layar
    const d = Math.min(maxPull, dy * 0.38);
    setDistance(d);
  };

  const finish = () => {
    if (!pulling.current) return;
    pulling.current = false;
    if (armed.current && distance >= threshold && !refreshing) {
      setRefreshing(true);
      setDistance(44);
      window.setTimeout(() => { window.location.reload(); }, 180);
      return;
    }
    setDistance(0);
    armed.current = false;
  };

  const show = distance > 0 || refreshing;
  const progress = Math.min(1, distance / threshold);

  return (
    <div
      className={`relative ${className}`}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={finish}
      onTouchCancel={() => { pulling.current = false; armed.current = false; setDistance(0); }}
    >
      {show && (
        <div className={`pointer-events-none absolute left-0 right-0 z-[80] flex justify-center sm:hidden ${indicator === 'top' ? 'top-[env(safe-area-inset-top)]' : 'top-full'}`} aria-hidden="true">
          <div
            className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 dark:border-slate-700 bg-white/95 dark:bg-slate-800/95 px-2.5 py-1 shadow-sm backdrop-blur-sm"
            style={{ transform: `translateY(${indicator === 'top' ? (refreshing ? 4 : Math.min(4, distance - 40)) : Math.max(0, distance - 32)}px)`, opacity: refreshing ? 1 : Math.max(0.45, progress) }}
          >
            <Loader2
              className={`w-3 h-3 text-slate-500 dark:text-slate-300 ${refreshing || progress >= 1 ? 'animate-spin' : ''}`}
              style={!refreshing && progress < 1 ? { transform: `rotate(${progress * 220}deg)` } : undefined}
            />
            <span className="text-[10px] font-semibold tracking-wide text-slate-600 dark:text-slate-200">
              {refreshing ? 'Memuat ulang...' : progress >= 1 ? 'Lepas untuk refresh' : 'Tarik untuk refresh'}
            </span>
          </div>
        </div>
      )}
      {children}
    </div>
  );
}
