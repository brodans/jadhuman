import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

interface SelectOption { value: string; label: string; description?: string; disabled?: boolean; }

interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  searchable?: boolean;
  className?: string;
}

export default function Select({ value, onChange, options, placeholder = 'Pilih...', disabled, searchable, className = '' }: SelectProps) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [pos, setPos] = useState({ top: 0, left: 0, width: 0, openUp: false });
  const rootRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const selected = options.find(o => o.value === value);

  const updatePos = () => {
    const btn = btnRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const margin = 8;
    const gap = 0;
    // Measure the rendered menu when available so its edge always sits exactly
    // against the trigger, even when the number of options changes.
    const menuH = menuRef.current?.getBoundingClientRect().height || 280;
    const maxH = Math.max(120, window.innerHeight - margin * 2);
    const spaceBelow = window.innerHeight - r.bottom - margin;
    const spaceAbove = r.top - margin;
    const openUp = spaceBelow < menuH && spaceAbove > spaceBelow;
    const height = Math.min(menuH, maxH);
    setPos({
      top: openUp ? Math.max(margin, r.top - gap - height) : Math.min(r.bottom + gap, window.innerHeight - margin - height),
      left: Math.min(Math.max(margin, r.left), Math.max(margin, window.innerWidth - r.width - margin)),
      width: r.width,
      openUp,
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePos();
    const measure = requestAnimationFrame(updatePos);
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      cancelAnimationFrame(measure);
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (rootRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!searchable || !s) return options;
    return options.filter(o => o.label.toLowerCase().includes(s) || (o.description || '').toLowerCase().includes(s));
  }, [options, q, searchable]);

  return (
    <div className={`relative ${className}`} ref={rootRef}>
      <button ref={btnRef} type="button" disabled={disabled} onClick={() => !disabled && setOpen(v => !v)}
        className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-sm transition-all ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'} ${open ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-300 dark:border-slate-600 hover:border-slate-400 dark:hover:border-slate-500'} bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100`}>
        <span className={`truncate text-left ${selected ? '' : 'text-slate-400 dark:text-slate-500'}`}>{selected?.label || placeholder}</span>
        <ChevronDown className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              ref={menuRef}
              initial={{ opacity: 0, y: pos.openUp ? 6 : -6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: pos.openUp ? 4 : -4, scale: 0.98 }}
              transition={{ duration: 0.15 }}
              style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width, maxHeight: 'calc(100vh - 16px)', zIndex: 1200 }}
              className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-xl overflow-hidden"
            >
              {searchable && (
                <div className="p-2 border-b border-slate-200 dark:border-slate-700">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input value={q} onChange={e => setQ(e.target.value)} placeholder="Cari..." autoFocus className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 text-sm outline-none focus:border-blue-500 text-slate-800 dark:text-slate-100" />
                  </div>
                </div>
              )}
              <div className="max-h-60 overflow-auto p-1.5">
                {filtered.length === 0 ? <div className="px-3 py-6 text-center text-sm text-slate-400">Tidak ada opsi</div> : filtered.map(o => {
                  const active = o.value === value;
                  return (
                    <button key={o.value} type="button" disabled={o.disabled} onClick={() => { onChange(o.value); setOpen(false); setQ(''); }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm text-left transition-colors ${active ? 'bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300' : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60'} ${o.disabled ? 'opacity-40 cursor-not-allowed' : ''}`}>
                      <div className="min-w-0">
                        <div className="truncate font-medium">{o.label}</div>
                        {o.description && <div className="text-[11px] text-slate-400 truncate">{o.description}</div>}
                      </div>
                      {active && <Check className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}
