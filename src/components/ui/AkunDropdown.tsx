import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { UserCircle } from 'lucide-react';

export interface AkunDropdownItem {
  id: string;
  label: string;
  hint?: string;
  icon?: ReactNode;
  onClick: () => void;
  tone?: 'default' | 'danger';
}

interface AkunDropdownProps {
  displayName: string;
  subtitle?: string;
  roleLabel?: string;
  photoUrl?: string | null;
  items: AkunDropdownItem[];
}

const LEBAR_MENU = 280;
const MARGIN = 12;

export default function AkunDropdown({ displayName, subtitle, roleLabel, photoUrl, items }: AkunDropdownProps) {
  const [open, setOpen] = useState(false);
  const [lebar, setLebar] = useState(LEBAR_MENU);
  const [pos, setPos] = useState({ top: 0, left: 0, openUp: false });
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const updatePos = () => {
    const el = rootRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const ruang = window.innerWidth - MARGIN * 2;
    const w = Math.max(220, Math.min(LEBAR_MENU, ruang));
    setLebar(w);
    const gap = 8;
    const menuHeight = menuRef.current?.getBoundingClientRect().height || 260;
    const spaceBelow = window.innerHeight - r.bottom - MARGIN;
    const spaceAbove = r.top - MARGIN;
    const openUp = spaceBelow < menuHeight && spaceAbove > spaceBelow;
    const top = openUp
      ? Math.max(MARGIN, r.top - gap - Math.min(menuHeight, spaceAbove))
      : Math.min(r.bottom + gap, window.innerHeight - MARGIN - Math.min(menuHeight, window.innerHeight - MARGIN * 2));
    const left = Math.min(Math.max(MARGIN, r.right - w), window.innerWidth - w - MARGIN);
    setPos({ top, left, openUp });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePos();
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const initials = displayName.split(' ').filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase() ?? '').join('');

  const avatar = (size: 'sm' | 'md') => {
    const cls = size === 'sm' ? 'w-8 h-8 text-[11px]' : 'w-10 h-10 text-xs';
    if (photoUrl) return <img src={photoUrl} alt={displayName} className={`${cls} rounded-full object-cover border border-slate-200 dark:border-slate-600 shrink-0`} />;
    return <div className={`${cls} rounded-full flex items-center justify-center shrink-0 border bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600 font-bold`}>{initials || <UserCircle className="w-4 h-4" />}</div>;
  };

  const menu = createPortal(
    <AnimatePresence>
      {open && (
        <motion.div ref={menuRef} initial={{ opacity: 0, y: pos.openUp ? 6 : -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: pos.openUp ? 4 : -4, scale: 0.98 }} transition={{ duration: 0.14, ease: 'easeOut' }} role="menu"
          style={{ width: lebar, position: 'fixed', top: pos.top, left: pos.left }}
          className="z-[1000] max-h-[calc(100dvh-24px)] rounded-2xl border border-[var(--app-border)] bg-[var(--app-card)] shadow-[0_18px_44px_-12px_rgba(16,22,35,0.28)] overflow-x-hidden overflow-y-auto">
          <div className="flex items-center gap-3 px-4 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-b border-[var(--app-border)]">
            {avatar('md')}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100 break-words leading-snug">{displayName}</p>
              {(subtitle || roleLabel) && (
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {roleLabel && <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">{roleLabel}</span>}
                  {subtitle && <span className="text-[11px] text-slate-500 dark:text-slate-400 break-words">{subtitle}</span>}
                </div>
              )}
            </div>
          </div>
          <div className="p-1.5 space-y-0.5">
            {items.map((item) => (
              <button key={item.id} type="button" role="menuitem" onClick={() => { setOpen(false); item.onClick(); }}
                className={`w-full flex items-start gap-2.5 px-3 py-2.5 rounded-lg text-left transition-colors ${item.tone === 'danger' ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30' : 'text-slate-700 dark:text-slate-200 hover:bg-[var(--app-accent)]/70 dark:hover:bg-slate-700/50'}`}>
                {item.icon && <span className="mt-0.5 shrink-0">{item.icon}</span>}
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold">{item.label}</span>
                  {item.hint && <span className="block text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 break-words leading-snug">{item.hint}</span>}
                </span>
              </button>
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>, document.body
  );

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button type="button" onClick={() => setOpen((p) => !p)} aria-haspopup="menu" aria-expanded={open} aria-label={`Menu akun — ${displayName}`} title={displayName}
        className={`flex h-10 items-center rounded-xl border pl-1 pr-1 sm:pr-2.5 gap-1.5 sm:gap-2 transition-all cursor-pointer shadow-sm ${open ? 'border-[var(--app-primary)] ring-2 ring-[var(--app-primary)]/20' : 'border-[var(--app-border)] hover:border-[var(--app-primary)]/40 hover:bg-[var(--app-accent)]/40'} bg-[var(--app-card)]`}>
        {avatar('sm')}
        <span className="hidden sm:inline text-sm font-semibold text-[var(--app-fg)] max-w-[130px] truncate">{displayName}</span>
        <svg className={`hidden sm:block w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {menu}
    </div>
  );
}
