import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type InputHTMLAttributes, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { today } from '../lib/format';
import Icon from './Icon';

export type Choice = { value: string; label: string };

const FILLED = 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800';
const OUTLINE = 'border-slate-400 bg-transparent hover:border-primary-400 dark:border-slate-500 dark:hover:border-primary-500';
const FLOATING = 'pointer-events-none absolute -top-2 left-2.5 z-10 max-w-[calc(100%_-_1.5rem)] truncate bg-white px-1 text-xs font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400';
const FOCUS = 'focus:border-primary-500 focus:ring-primary-500/20';
const BOX = 'w-full rounded-lg border text-slate-900 transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-50 dark:text-white';

export function Label({ htmlFor, required, children }: { htmlFor?: string; required?: boolean; children: ReactNode }) {
  return <label htmlFor={htmlFor} className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">{children} {required && <span className="text-red-500">*</span>}</label>;
}

type Common = { label?: string; variant?: 'filled' | 'outline'; required?: boolean; disabled?: boolean; placeholder?: string };

/* ── Isian teks ─────────────────────────────────────────────────────── */

type TextProps = Common & Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'prefix'> & { value: string; onChange: (value: string) => void; prefix?: ReactNode; suffix?: ReactNode; clearable?: boolean };

export function TextInput({ label, variant = 'filled', required, value, onChange, prefix, suffix, clearable, type = 'text', className = '', ...rest }: TextProps) {
  const autoId = useId();
  const id = rest.id || autoId;
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const floating = variant === 'outline' && !!label;
  const password = type === 'password';
  return (
    <div className={className}>
      {label && !floating && <Label htmlFor={id} required={required}>{label}</Label>}
      <div className="relative">
        {floating && <label htmlFor={id} className={focused || value ? FLOATING : 'sr-only'}>{label}</label>}
        {prefix && <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">{prefix}</div>}
        <input {...rest} id={id} type={password && revealed ? 'text' : type} value={value} onChange={event => onChange(event.target.value)}
          onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} aria-required={required || undefined}
          className={`${BOX} ${variant === 'outline' ? OUTLINE : FILLED} ${FOCUS} px-4 py-2.5 text-sm ${prefix ? 'pl-11' : ''} ${suffix || clearable || password ? 'pr-11' : ''}`} />
        <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-2 text-slate-400">
          {clearable && value && <button type="button" aria-label="Hapus" onClick={() => onChange('')} className="transition-colors hover:text-slate-600 dark:hover:text-slate-300"><Icon name="close" size="lg" /></button>}
          {password && <button type="button" aria-label={revealed ? 'Sembunyikan' : 'Tampilkan'} onClick={() => setRevealed(current => !current)} className="transition-colors hover:text-slate-600 dark:hover:text-slate-300"><Icon name={revealed ? 'eye-off' : 'eye'} size="lg" /></button>}
          {suffix}
        </div>
      </div>
    </div>
  );
}

/* ── Panel melayang ─────────────────────────────────────────────────── */

type Placement = { left: number; top: number; width: number; maxHeight: number };

/** Panel di bawah atau di atas isian, menutup saat klik di luar atau Escape. */
function useFloating(anchor: RefObject<HTMLElement | null>, open: boolean, onClose: () => void, limit: number, minWidth = 0) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<Placement>({ left: 0, top: 0, width: 0, maxHeight: limit });
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const rect = anchor.current?.getBoundingClientRect();
      if (!rect) return;
      const below = window.innerHeight - rect.bottom - 16;
      const above = rect.top - 16;
      const up = below < Math.min(limit, 220) && above > below;
      const maxHeight = Math.max(150, Math.min(limit, up ? above : below));
      const height = Math.min(maxHeight, panelRef.current?.offsetHeight || maxHeight);
      const width = Math.max(rect.width, minWidth);
      setPlace({ left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)), top: Math.max(8, up ? rect.top - height - 6 : rect.bottom + 6), width, maxHeight });
    };
    update();
    const observer = new ResizeObserver(update);
    if (panelRef.current) observer.observe(panelRef.current);
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!anchor.current?.contains(target) && !panelRef.current?.contains(target)) closeRef.current();
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      closeRef.current();
    };
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open, anchor, limit, minWidth]);
  return { panelRef, place };
}

const floatingStyle = ({ left, top, width, maxHeight }: Placement) => ({ left, top, width, maxHeight });

/* ── Pilihan ────────────────────────────────────────────────────────── */

type SelectProps = Common & { value: string; options: Choice[]; onChange: (value: string) => void; clearable?: boolean; loading?: boolean };

const RENDER_LIMIT = 200;

/** Pilihan berbentuk isian: ketik untuk menyaring. Dipakai untuk data referensi. */
export function Autocomplete({ label, variant = 'filled', required, disabled, value, options, onChange, placeholder = 'Cari...', clearable = true, loading }: SelectProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState<string | null>(null);
  const [cursor, setCursor] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const close = () => { setOpen(false); setKeyword(null); setCursor(-1); };
  const { panelRef, place } = useFloating(boxRef, open, close, 240);
  const selected = options.find(option => option.value === value);
  const shown = useMemo(() => {
    const needle = keyword?.trim().toLowerCase();
    return needle ? options.filter(option => option.label.toLowerCase().includes(needle)) : options;
  }, [options, keyword]);
  const floating = variant === 'outline' && !!label;
  const pick = (option: Choice) => { onChange(option.value); close(); };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setCursor(current => Math.max(0, Math.min(Math.min(shown.length, RENDER_LIMIT) - 1, current + (event.key === 'ArrowDown' ? 1 : -1))));
    } else if (event.key === 'Enter' && open && shown[cursor]) {
      event.preventDefault();
      pick(shown[cursor]);
    } else if (event.key === 'Tab') close();
  };
  useEffect(() => { if (cursor >= 0) panelRef.current?.querySelector('[data-cursor="true"]')?.scrollIntoView({ block: 'nearest' }); }, [cursor, panelRef]);

  return (
    <div>
      {label && !floating && <Label htmlFor={id} required={required}>{label}</Label>}
      <div ref={boxRef} className="relative">
        {floating && <label htmlFor={id} className={open || value ? FLOATING : 'sr-only'}>{label}</label>}
        <input ref={inputRef} id={id} autoComplete="off" role="combobox" aria-expanded={open} aria-controls={`${id}-list`} disabled={disabled} placeholder={loading ? 'Memuat pilihan...' : placeholder}
          value={keyword ?? selected?.label ?? (value && !loading ? value : '')} onFocus={event => { setOpen(true); event.target.select(); }} onClick={() => setOpen(true)}
          onChange={event => { setKeyword(event.target.value); setOpen(true); setCursor(-1); if (!event.target.value && value && clearable) onChange(''); }} onKeyDown={onKeyDown}
          className={`${BOX} ${variant === 'outline' ? OUTLINE : FILLED} ${FOCUS} truncate px-4 py-2.5 text-sm ${clearable && value ? 'pr-16' : 'pr-10'}`} />
        <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1">
          {clearable && value && !disabled && <button type="button" tabIndex={-1} aria-label={`Hapus ${label || 'pilihan'}`} onClick={() => { onChange(''); setKeyword(null); inputRef.current?.focus(); }} className="p-0.5 text-slate-400 transition-colors hover:text-slate-600"><Icon name="close" size="lg" /></button>}
          <Icon name={loading ? 'loading' : 'chevron-down'} size="xl" className={`pointer-events-none text-slate-400 transition-transform ${open && !loading ? 'rotate-180' : ''}`} />
        </div>
      </div>
      {open && !disabled && createPortal(
        <div className="jtl"><div ref={panelRef} id={`${id}-list`} role="listbox" style={floatingStyle(place)} className="fixed z-[1200] overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-800">
          {shown.slice(0, RENDER_LIMIT).map((option, index) => (
            <button key={option.value} type="button" role="option" aria-selected={option.value === value} data-cursor={index === cursor} onMouseDown={event => event.preventDefault()} onClick={() => pick(option)}
              className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition-colors ${option.value === value ? 'bg-primary-50 text-primary-700 dark:bg-primary-900/20 dark:text-primary-300' : index === cursor ? 'bg-slate-100 text-slate-900 dark:bg-slate-700 dark:text-white' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700/50'}`}>
              <span className="truncate">{option.label}</span>{option.value === value && <Icon name="check" className="ml-2" />}
            </button>
          ))}
          {!shown.length && <p className="px-4 py-6 text-center text-sm text-slate-400">{loading ? 'Memuat pilihan...' : 'Tidak ada data'}</p>}
          {shown.length > RENDER_LIMIT && <p className="px-4 py-2 text-center text-xs text-slate-400">Menampilkan {RENDER_LIMIT} dari {shown.length}. Ketik untuk mempersempit.</p>}
        </div></div>, document.body)}
    </div>
  );
}

/** Pilihan berbentuk tombol untuk daftar pendek. */
export function Select({ label, variant = 'filled', required, disabled, value, options, onChange, placeholder = 'Pilih...', clearable = true }: SelectProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { panelRef, place } = useFloating(boxRef, open, () => setOpen(false), 288);
  const selected = options.find(option => option.value === value);
  const floating = variant === 'outline' && !!label;
  const show = () => { setCursor(Math.max(0, options.findIndex(option => option.value === value))); setOpen(true); };
  const pick = (next: string) => { onChange(next); setOpen(false); buttonRef.current?.focus(); };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp'].includes(event.key)) { event.preventDefault(); show(); }
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setCursor(current => Math.max(0, Math.min(options.length - 1, current + (event.key === 'ArrowDown' ? 1 : -1))));
    } else if (event.key === 'Enter' && options[cursor]) {
      event.preventDefault();
      pick(options[cursor].value);
    } else if (event.key === 'Tab') setOpen(false);
  };
  return (
    <div>
      {label && !floating && <Label htmlFor={id} required={required}>{label}</Label>}
      <div ref={boxRef} className="relative">
        {floating && <label htmlFor={id} className={open || value ? FLOATING : 'sr-only'}>{label}</label>}
        <button ref={buttonRef} id={id} type="button" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`} disabled={disabled} onKeyDown={onKeyDown} onClick={() => (open ? setOpen(false) : show())}
          className={`flex w-full items-center rounded-lg border px-4 py-2.5 text-left text-sm text-slate-900 transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-50 dark:text-white ${open ? 'border-primary-500 ring-2 ring-primary-500/20' : `${variant === 'outline' ? OUTLINE : FILLED} ${FOCUS}`} ${variant === 'filled' && open ? 'bg-white dark:bg-slate-800' : ''}`}>
          <span className={`min-w-0 flex-1 truncate ${clearable && selected ? 'pr-7' : ''} ${selected ? '' : 'text-slate-400'}`}>{selected?.label || placeholder}</span>
          <Icon name="chevron-down" size="xl" className={`text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {clearable && selected && !disabled && <button type="button" tabIndex={-1} aria-label={`Hapus ${label || 'pilihan'}`} onClick={() => pick('')} className="absolute right-9 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-300"><Icon name="close" size="lg" /></button>}
      </div>
      {open && createPortal(
        <div className="jtl"><div ref={panelRef} id={`${id}-list`} role="listbox" style={floatingStyle(place)} className="fixed z-[1200] flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-800">
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {options.map((option, index) => (
              <button key={option.value} type="button" role="option" aria-selected={option.value === value} onMouseDown={event => event.preventDefault()} onClick={() => pick(option.value)}
                className={`flex w-full items-center rounded-md px-3 py-2.5 text-left text-sm transition-colors ${option.value === value ? 'bg-primary-50 font-medium text-primary-600 dark:bg-primary-950/40 dark:text-primary-300' : index === cursor ? 'bg-slate-100 text-slate-900 dark:bg-slate-700 dark:text-white' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700'}`}>
                <span className="truncate">{option.label}</span>{option.value === value && <Icon name="check" size="lg" className="ml-auto" />}
              </button>
            ))}
            {!options.length && <div className="px-3 py-6 text-center text-sm text-slate-400">Tidak ada data</div>}
          </div>
        </div></div>, document.body)}
    </div>
  );
}

/* ── Tanggal ────────────────────────────────────────────────────────── */

const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const iso = (year: number, month: number, day: number) => new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
const toDisplay = (value: string) => { const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value); return match ? `${match[3]}/${match[2]}/${match[1]}` : ''; };
const fromDisplay = (text: string) => {
  const match = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text.trim());
  if (!match) return '';
  const value = iso(Number(match[3]), Number(match[2]), Number(match[1]));
  return value.slice(5, 7) === match[2].padStart(2, '0') ? value : '';
};

function Calendar({ value, min, max, onPick }: { value: string; min?: string; max?: string; onPick: (value: string) => void }) {
  const now = today();
  const start = value || now;
  const [year, setYear] = useState(Number(start.slice(0, 4)));
  const [month, setMonth] = useState(Number(start.slice(5, 7)));
  const [choosing, setChoosing] = useState(false);
  const blocked = (day: string) => (!!min && day < min) || (!!max && day > max);
  const shift = (step: number) => {
    const next = new Date(Date.UTC(year, month - 1 + step, 1));
    setYear(next.getUTCFullYear());
    setMonth(next.getUTCMonth() + 1);
  };
  const offset = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const days = Array.from({ length: 42 }, (_, index) => iso(year, month, index - offset + 1));
  const lastYear = max ? Number(max.slice(0, 4)) : Number(now.slice(0, 4)) + 10;
  const firstYear = min ? Number(min.slice(0, 4)) : Number(now.slice(0, 4)) - 100;
  const nav = 'flex h-8 w-8 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700';
  const item = (active: boolean) => active ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700';
  return (
    <>
      <div className="mb-2 flex items-center justify-between gap-2">
        <button type="button" onClick={() => setChoosing(current => !current)} className="flex min-w-0 items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-700"><span className="truncate">{MONTHS[month - 1]} {year}</span><Icon name={choosing ? 'menu-up' : 'menu-down'} /></button>
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" aria-label="Bulan Sebelumnya" onClick={() => shift(-1)} className={nav}><Icon name="chevron-left" size="lg" /></button>
          <button type="button" aria-label="Bulan Berikutnya" onClick={() => shift(1)} className={nav}><Icon name="chevron-right" size="lg" /></button>
        </div>
      </div>
      {choosing ? (
        <div className="flex gap-2">
          <div className="grid flex-1 grid-cols-3 gap-1">{MONTHS.map((name, index) => <button key={name} type="button" onClick={() => { setMonth(index + 1); setChoosing(false); }} className={`rounded-lg px-1 py-2 text-xs font-medium transition-colors ${item(index + 1 === month)}`}>{name.slice(0, 3)}</button>)}</div>
          <div className="max-h-52 w-24 shrink-0 overflow-y-auto rounded-lg border border-slate-200 p-1 dark:border-slate-700">{Array.from({ length: lastYear - firstYear + 1 }, (_, index) => lastYear - index).map(option => <button key={option} type="button" ref={node => { if (option === year) node?.scrollIntoView({ block: 'nearest' }); }} onClick={() => setYear(option)} className={`w-full rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${item(option === year)}`}>{option}</button>)}</div>
        </div>
      ) : (
        <div className="grid grid-cols-7 gap-0.5 text-center">
          {DAYS.map(day => <div key={day} className="py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">{day}</div>)}
          {days.map(day => (
            <button key={day} type="button" disabled={blocked(day)} aria-label={toDisplay(day)} aria-pressed={day === value} onClick={() => onPick(day)}
              className={`flex h-9 items-center justify-center rounded-full text-sm transition-colors ${day === value ? 'bg-primary-600 font-bold text-white' : day === now ? 'font-bold text-primary-600 ring-1 ring-primary-300 dark:text-primary-300' : Number(day.slice(5, 7)) !== month ? 'text-slate-300 dark:text-slate-600' : 'text-slate-700 dark:text-slate-200'} ${blocked(day) ? 'cursor-not-allowed opacity-40' : day === value ? '' : 'hover:bg-primary-50 dark:hover:bg-slate-700'}`}>{Number(day.slice(8))}</button>
          ))}
        </div>
      )}
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 dark:border-slate-700">
        <button type="button" disabled={blocked(now)} onClick={() => onPick(now)} className="rounded-lg px-2 py-1 text-xs font-semibold text-primary-600 transition-colors hover:bg-primary-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-primary-300 dark:hover:bg-slate-700">Hari Ini</button>
        <button type="button" onClick={() => onPick('')} className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700">Bersihkan</button>
      </div>
    </>
  );
}

export function DateInput({ label, required, disabled, value, onChange, min, max }: { label?: string; required?: boolean; disabled?: boolean; value: string; onChange: (value: string) => void; min?: string; max?: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const { panelRef, place } = useFloating(boxRef, open, () => setOpen(false), 420, 288);
  const commit = () => {
    if (text === null) return;
    const next = fromDisplay(text);
    if (!text.trim()) onChange('');
    else if (next && (!min || next >= min) && (!max || next <= max)) onChange(next);
    setText(null);
  };
  return (
    <div>
      {label && <Label htmlFor={id} required={required}>{label}</Label>}
      <div ref={boxRef} className={`relative rounded-lg border bg-white transition-colors focus-within:border-primary-500 focus-within:ring-2 focus-within:ring-primary-500/20 dark:bg-slate-800 ${disabled ? 'opacity-50' : ''} border-slate-300 dark:border-slate-600`}>
        <input id={id} aria-label={label ? undefined : 'Tanggal'} placeholder="DD/MM/YYYY" inputMode="numeric" autoComplete="off" disabled={disabled} value={text ?? toDisplay(value)} onClick={() => setOpen(true)} onFocus={() => setOpen(true)}
          onChange={event => setText(event.target.value)} onBlur={commit} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); commit(); setOpen(false); } else if (event.key === 'Tab') setOpen(false); }}
          className="w-full bg-transparent px-4 py-2.5 pr-11 text-sm text-slate-900 outline-none disabled:cursor-not-allowed dark:text-white" />
        <Icon name="calendar-blank-outline" size="lg" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-700 dark:text-slate-300" />
      </div>
      {open && !disabled && createPortal(
        <div className="jtl"><div ref={panelRef} role="dialog" aria-label="Pilih Tanggal" onMouseDown={event => event.preventDefault()} style={{ left: place.left, top: place.top, width: Math.min(place.width, 336) }} className="fixed z-[1200] rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-800">
          <Calendar key={value} value={value} min={min} max={max} onPick={next => { setText(null); onChange(next); setOpen(false); }} />
        </div></div>, document.body)}
    </div>
  );
}

export function TimeInput({ label, required, disabled, value, onChange }: { label?: string; required?: boolean; disabled?: boolean; value: string; onChange: (value: string) => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const hourRef = useRef<HTMLDivElement>(null);
  const minuteRef = useRef<HTMLDivElement>(null);
  const { panelRef, place } = useFloating(boxRef, open, () => setOpen(false), 420, 220);
  const [h, m] = (value || '--:--').split(':');
  const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
  const minutes = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
  const set = (nh: string, nm: string) => onChange(`${nh}:${nm}`);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      hourRef.current?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({ block: 'center' });
      minuteRef.current?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({ block: 'center' });
    }, 0);
    return () => window.clearTimeout(t);
  }, [open, h, m]);

  return (
    <div>
      {label && <Label htmlFor={id} required={required}>{label}</Label>}
      <div ref={boxRef} className={`relative rounded-lg border bg-white transition-colors focus-within:border-primary-500 focus-within:ring-2 focus-within:ring-primary-500/20 dark:bg-slate-800 ${disabled ? 'opacity-50' : ''} border-slate-300 dark:border-slate-600`}>
        <button type="button" id={id} disabled={disabled} onClick={() => !disabled && setOpen(o => !o)} className="flex w-full items-center justify-between gap-2 bg-transparent px-4 py-2.5 text-sm text-slate-900 outline-none disabled:cursor-not-allowed dark:text-white">
          <span className={value ? 'tabular-nums' : 'text-slate-400'}>{value || '--:--'}</span>
          <Icon name="clock-outline" size="lg" className="text-slate-700 dark:text-slate-300" />
        </button>
      </div>
      {open && !disabled && createPortal(
        <div className="jtl"><div ref={panelRef} role="dialog" aria-label="Pilih Jam" style={{ left: place.left, top: place.top, width: Math.min(Math.max(place.width, 220), 280) }} className="fixed z-[1200] rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-800">
          <div className="grid grid-cols-2 gap-2">
            <div><p className="mb-1 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-400">Jam</p><div ref={hourRef} className="max-h-52 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700">{hours.map(hh => <button key={hh} type="button" data-active={hh === h} onClick={() => set(hh, minutes.includes(m) ? m : '00')} className={`block w-full px-2 py-1.5 text-sm tabular-nums transition-colors ${hh === h ? 'bg-primary-500 text-white' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700'}`}>{hh}</button>)}</div></div>
            <div><p className="mb-1 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-400">Menit</p><div ref={minuteRef} className="max-h-52 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700">{minutes.map(mm => <button key={mm} type="button" data-active={mm === m} onClick={() => { set(hours.includes(h) ? h : '00', mm); setOpen(false); }} className={`block w-full px-2 py-1.5 text-sm tabular-nums transition-colors ${mm === m ? 'bg-primary-500 text-white' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700'}`}>{mm}</button>)}</div></div>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <button type="button" onClick={() => { const now = new Date(); set(String(now.getHours()).padStart(2, '0'), String(now.getMinutes()).padStart(2, '0')); setOpen(false); }} className="text-xs font-semibold text-primary-600 hover:underline dark:text-primary-400">Sekarang</button>
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700">Tutup</button>
          </div>
        </div></div>, document.body)}
    </div>
  );
}


export type SimpleOption = { value: string | number; label: string };

export function SimpleSelect({ value, options, onChange, ariaLabel, className = '' }: {
  value: string | number;
  options: SimpleOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const { panelRef, place } = useFloating(boxRef, open, () => setOpen(false), 420, 120);
  const selected = options.find(o => String(o.value) === String(value));
  return (
    <div ref={boxRef} className={`relative ${className}`}>
      <button type="button" aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(o => !o)}
        className="flex min-h-9 w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-700 outline-none transition-colors hover:border-slate-400 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">
        <span className="truncate tabular-nums">{selected?.label ?? String(value)}</span>
        <Icon name="chevron-down" className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && createPortal(
        <div className="jtl"><div ref={panelRef} role="listbox" aria-label={ariaLabel} style={{ left: place.left, top: place.top, width: Math.max(place.width, 96), minWidth: place.width }} className="fixed z-[1200] max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-800">
          {options.map(opt => {
            const active = String(opt.value) === String(value);
            return <button key={String(opt.value)} type="button" role="option" aria-selected={active} onClick={() => { onChange(String(opt.value)); setOpen(false); }}
              className={`block w-full rounded-lg px-3 py-2 text-left text-sm transition-colors ${active ? 'bg-primary-50 font-semibold text-primary-700 dark:bg-primary-900/30 dark:text-primary-300' : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700'}`}>{opt.label}</button>;
          })}
        </div></div>, document.body)}
    </div>
  );
}
export function Switch({ label, hint, valueText, checked, disabled, onChange, className = '' }: { label: string; hint?: string; valueText?: string; checked: boolean; disabled?: boolean; onChange: (value: boolean) => void; className?: string }) {
  return (
    <label className={`flex flex-col gap-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700 ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'} ${className}`}>
      <span><strong className="block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</strong>{hint && <small className="text-slate-500">{hint}</small>}</span>
      <span className="flex items-center gap-2">
        <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} />
        <span className="relative h-6 w-11 rounded-full bg-slate-300 transition after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition peer-checked:bg-primary-500 peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-primary-500/50" />
        {valueText && <span className="text-sm text-slate-600 dark:text-slate-300">{valueText}</span>}
      </span>
    </label>
  );
}
