import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { Label, type Choice } from './inputs';

/** Pilihan ganda dengan chip dan pencarian. */
export default function MultiSelect({ label, required, value, options, placeholder, onChange }: { label?: string; required?: boolean; value: string[]; options: Choice[]; placeholder: string; onChange: (value: string[]) => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [place, setPlace] = useState<{ left: number; top: number; width: number; maxHeight: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const found = options.filter(option => option.label.toLowerCase().includes(text.toLowerCase()));

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const box = boxRef.current?.getBoundingClientRect();
      if (!box) return;
      const below = window.innerHeight - box.bottom - 16;
      const above = box.top - 16;
      const up = below < 220 && above > below;
      const maxHeight = Math.max(150, Math.min(240, up ? above : below));
      setPlace({ left: box.left, top: up ? Math.max(8, box.top - maxHeight - 6) : box.bottom + 6, width: box.width, maxHeight });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => { window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true); };
  }, [open, value.length]);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!boxRef.current?.contains(target) && !listRef.current?.contains(target)) { setOpen(false); setText(''); }
    };
    document.addEventListener('pointerdown', close, true);
    return () => document.removeEventListener('pointerdown', close, true);
  }, [open]);

  const toggle = (item: string) => { onChange(value.includes(item) ? value.filter(other => other !== item) : [...value, item]); setText(''); inputRef.current?.focus(); };
  return (
    <div className="w-full">
      {label && <Label htmlFor={id} required={required}>{label}</Label>}
      <div ref={boxRef} onClick={() => { setOpen(true); inputRef.current?.focus(); }} className={`flex min-h-10 w-full flex-wrap items-center gap-1.5 rounded-lg border bg-white px-3 py-1.5 text-sm transition-all duration-200 dark:bg-slate-800 ${open ? 'border-primary-500 ring-2 ring-primary-500/20' : 'border-slate-300 hover:border-slate-400 dark:border-slate-600'}`}>
        {value.map(item => <span key={item} className="inline-flex items-center gap-1 rounded-full bg-primary-100 px-2 py-0.5 text-xs font-medium text-primary-700 dark:bg-primary-900/30 dark:text-primary-300">{options.find(option => option.value === item)?.label || item}<button type="button" aria-label="Hapus" onClick={event => { event.stopPropagation(); onChange(value.filter(other => other !== item)); }} className="rounded-full p-0.5 hover:bg-black/10"><Icon name="close" size="xs" /></button></span>)}
        <input id={id} ref={inputRef} role="combobox" aria-expanded={open} autoComplete="off" value={text} placeholder={value.length ? '' : placeholder} onFocus={() => setOpen(true)} onChange={event => { setText(event.target.value); setOpen(true); }}
          onKeyDown={event => {
            if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false); }
            else if (event.key === 'Enter') { event.preventDefault(); if (open && found[0]) toggle(found[0].value); }
            else if (event.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
            else if (event.key === 'Tab') setOpen(false);
          }} className="min-w-[60px] flex-1 border-none bg-transparent py-1 text-slate-700 outline-none placeholder:text-slate-400 dark:text-slate-200" />
      </div>
      {open && place && createPortal(
        <div className="jtl"><div ref={listRef} role="listbox" aria-multiselectable="true" style={place} className="fixed z-[1200] overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-800">
          {found.map(option => {
            const chosen = value.includes(option.value);
            return <button key={option.value} type="button" role="option" aria-selected={chosen} onClick={() => toggle(option.value)} className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors ${chosen ? 'bg-primary-50 text-primary-700 dark:bg-primary-900/20 dark:text-primary-300' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700/50'}`}><span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${chosen ? 'border-primary-500 bg-primary-500 text-white' : 'border-slate-300 dark:border-slate-600'}`}>{chosen && <Icon name="check" size="xs" />}</span>{option.label}</button>;
          })}
          {!found.length && <div className="px-3 py-4 text-center text-sm text-slate-400">Data tidak ditemukan</div>}
        </div></div>, document.body)}
    </div>
  );
}
