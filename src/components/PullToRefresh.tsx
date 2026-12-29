import React, { useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

type Props = {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  disabled?: boolean;
};

export default function PullToRefresh({ children, className = '', style, disabled = false }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const startY = useRef(0);
  const startX = useRef(0);
  const pulling = useRef(false);
  const armed = useRef(false);
  const [distance, setDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const threshold = 72;
  const maxPull = 120;

  const canStart = () => {
    if (disabled || refreshing) return false;
    const el = ref.current;
    if (!el) return true;
    // allow when container itself is at top; if container is not scrollable this is fine too
    return el.scrollTop <= 0;
  };

  const onTouchStart = (e: React.TouchEvent) => {
    if (!canStart()) return;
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
      if (Math.abs(dx) > Math.abs(dy) || dy <= 6) {
        if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) pulling.current = false;
        return;
      }
      if (!canStart()) { pulling.current = false; return; }
      armed.current = true;
    }
    if (dy <= 0) { setDistance(0); return; }
    // dampen pull
    const d = Math.min(maxPull, dy * 0.45);
    setDistance(d);
  };

  const finish = () => {
    if (!pulling.current) return;
    pulling.current = false;
    if (armed.current && distance >= threshold && !refreshing) {
      setRefreshing(true);
      setDistance(56);
      // reload page (hard refresh of app state/data)
      window.setTimeout(() => {
        window.location.reload();
      }, 250);
      return;
    }
    setDistance(0);
    armed.current = false;
  };

  const onTouchEnd = () => finish();
  const onTouchCancel = () => { pulling.current = false; armed.current = false; setDistance(0); };

  const show = distance > 0 || refreshing;
  const progress = Math.min(1, distance / threshold);

  return (
    <div
      ref={ref}
      className={className}
      style={style}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchCancel}
    >
      {show && (
        <div
          className="pointer-events-none sticky top-0 z-[60] flex justify-center"
          style={{ height: 0, overflow: 'visible' }}
          aria-hidden="true"
        >
          <div
            className="mt-2 flex items-center gap-2 rounded-full border border-slate-200/80 dark:border-slate-700 bg-white/95 dark:bg-slate-800/95 px-3 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-200 shadow-sm"
            style={{ transform: `translateY(${Math.max(0, distance - 40)}px)`, opacity: refreshing ? 1 : Math.max(0.35, progress) }}
          >
            <Loader2 className={`w-3.5 h-3.5 ${refreshing || progress >= 1 ? 'animate-spin' : ''}`} style={!refreshing && progress < 1 ? { transform: `rotate(${progress * 180}deg)` } : undefined} />
            <span>{refreshing ? 'Merefresh...' : progress >= 1 ? 'Lepas untuk refresh' : 'Tarik untuk refresh'}</span>
          </div>
        </div>
      )}
      {children}
    </div>
  );
}
