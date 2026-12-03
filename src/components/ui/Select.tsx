import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export interface SelectOption { value: string; label: string; description?: string; disabled?: boolean; }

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
  const ref = useRef<HTMLDivElement>(null);
  const selected = options.find(o => o.value === value);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!searchable || !s) return options;
    return options.filter(o => o.label.toLowerCase().includes(s) || (o.description || '').toLowerCase().includes(s));
  }, [options, q, searchable]);

  return (
    <div className={`relative ${className}`} ref={ref}>
      <button type="button" disabled={disabled} onClick={() => !disabled && setOpen(v => !v)}
        className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-sm transition-all ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'} ${open ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-200 dark:border-slate-600 hover:border-slate-300 dark:hover:border-slate-500'} bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100`}>
        <span className={`truncate text-left ${selected ? '' : 'text-slate-400'}`}>{selected?.label || placeholder}</span>
        <ChevronDown className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.98 }} transition={{ duration: 0.15 }}
            className="absolute z-50 mt-2 w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-xl overflow-hidden">
            {searchable && (
              <div className="p-2 border-b border-slate-100 dark:border-slate-700/60">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input value={q} onChange={e => setQ(e.target.value)} placeholder="Cari..." className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 text-sm outline-none focus:border-blue-500" />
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
      </AnimatePresence>
    </div>
  );
}
