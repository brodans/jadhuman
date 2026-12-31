import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type DragEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useBackButton } from '../../hooks/useBackButton';
import { toast } from '../lib/feedback';
import { useAdminLink } from '../lib/links';
import type { IconName } from '../data/icons';
import type { ActionColor } from '../types';
import Icon from './Icon';

/* ── Tombol ─────────────────────────────────────────────────────────── */

const COLORS = { primary: 'var(--color-primary-500)', secondary: '#64748b', success: '#22c55e', warning: '#f59e0b', danger: '#ef4444' };
const SIZES = { sm: 'px-3 py-1.5 text-sm', md: 'px-5 py-2.5 text-sm' };

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { color?: keyof typeof COLORS; variant?: 'elevated' | 'outline' | 'ghost'; size?: keyof typeof SIZES; loading?: boolean; icon?: IconName };

export function Button({ color = 'primary', variant = 'elevated', size = 'md', loading, icon, children, className = '', disabled, type = 'button', ...rest }: ButtonProps) {
  const tone = COLORS[color];
  const style = variant === 'elevated' ? { backgroundColor: tone, color: '#fff' } : variant === 'outline' ? { borderColor: tone, color: tone } : { color: tone };
  const shape = {
    elevated: 'shadow-lg hover:shadow-xl',
    outline: 'border-2 bg-transparent hover:bg-black/5 dark:hover:bg-white/10',
    ghost: 'bg-transparent hover:bg-black/10 dark:hover:bg-white/10',
  }[variant];
  return (
    <button type={type} {...rest} disabled={disabled || loading} style={style}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all duration-200 ${SIZES[size]} ${shape} ${disabled || loading ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:opacity-90 active:scale-[0.98]'} ${className}`}>
      {loading ? <Icon name="loading" size="lg" /> : icon && <Icon name={icon} size="lg" />}
      {children}
    </button>
  );
}

const ACTION_COLORS: Record<ActionColor, string> = {
  blue: 'bg-primary-50 text-primary-600 ring-primary-600/15 hover:bg-primary-600 hover:text-white hover:ring-primary-600 hover:shadow-primary-600/30 dark:bg-primary-500/15 dark:text-primary-300 dark:ring-primary-400/20 dark:hover:bg-primary-500 dark:hover:text-white',
  red: 'bg-rose-50 text-rose-600 ring-rose-600/15 hover:bg-rose-600 hover:text-white hover:ring-rose-600 hover:shadow-rose-600/30 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/20 dark:hover:bg-rose-500 dark:hover:text-white',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15 hover:bg-emerald-600 hover:text-white hover:ring-emerald-600 hover:shadow-emerald-600/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/20 dark:hover:bg-emerald-500 dark:hover:text-white',
  amber: 'bg-amber-50 text-amber-700 ring-amber-600/20 hover:bg-amber-600 hover:text-white hover:ring-amber-600 hover:shadow-amber-600/30 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/20 dark:hover:bg-amber-500 dark:hover:text-white',
  violet: 'bg-violet-50 text-violet-600 ring-violet-600/15 hover:bg-violet-600 hover:text-white hover:ring-violet-600 hover:shadow-violet-600/30 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-400/20 dark:hover:bg-violet-500 dark:hover:text-white',
  cyan: 'bg-cyan-50 text-cyan-700 ring-cyan-600/20 hover:bg-cyan-600 hover:text-white hover:ring-cyan-600 hover:shadow-cyan-600/30 dark:bg-cyan-500/15 dark:text-cyan-300 dark:ring-cyan-400/20 dark:hover:bg-cyan-500 dark:hover:text-white',
  slate: 'bg-slate-100 text-slate-600 ring-slate-500/15 hover:bg-slate-600 hover:text-white hover:ring-slate-600 hover:shadow-slate-600/30 dark:bg-slate-700 dark:text-slate-300 dark:ring-slate-500/30 dark:hover:bg-slate-500 dark:hover:text-white',
};

export function ActionButton({ icon, label, color = 'blue', loading, onClick, disabled }: { icon: IconName; label: string; color?: ActionColor; loading?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" title={label} aria-label={label} disabled={loading || disabled} onClick={event => { event.stopPropagation(); onClick(); }}
      className={`grid size-8 shrink-0 place-items-center rounded-lg ring-1 ring-inset transition duration-150 ease-out hover:-translate-y-px hover:shadow-md active:translate-y-0 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${ACTION_COLORS[color]}`}>
      <Icon name={loading ? 'loading' : icon} size="lg" />
    </button>
  );
}

/** Tombol ikon putih pada bilah judul biru. */
export function HeaderButton({ icon, label, onClick, disabled, children }: { icon: IconName; label: string; onClick: () => void; disabled?: boolean; children?: ReactNode }) {
  return (
    <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick} className="relative flex h-10 w-10 items-center justify-center rounded-lg text-white transition-colors hover:bg-white/10 disabled:opacity-50">
      <Icon name={icon} size="xl" />{children}
    </button>
  );
}

/* ── Kerangka halaman ───────────────────────────────────────────────── */

/** Tanpa section berarti halaman Dashboard itu sendiri. */
export function Breadcrumb({ section, title }: { section?: string; title: string }) {
  const home = useAdminLink()('/dashboard');
  const muted = 'text-slate-500 dark:text-slate-400';
  if (!section) return <nav aria-label="Lokasi halaman" className="min-w-0 text-sm"><strong className="font-medium text-slate-900 dark:text-white">{title}</strong></nav>;
  return (
    <nav aria-label="Lokasi halaman" className="flex min-w-0 items-center gap-2 text-sm">
      {home ? <a {...home} className={`transition-colors hover:text-slate-700 dark:hover:text-slate-200 ${muted}`}>Dashboard</a> : <span className={`max-sm:hidden ${muted}`}>Dashboard</span>}
      <Icon name="chevron-right" className={`text-slate-400 ${home ? '' : 'max-sm:!hidden'}`} />
      {/* Di ponsel judul sudah tampil di bilah atas aplikasi. */}
      <span className={`truncate sm:shrink-0 ${muted}`}>{section}</span>
      <Icon name="chevron-right" className="text-slate-400 max-sm:!hidden" />
      <strong className="truncate font-medium max-sm:sr-only text-slate-900 dark:text-white">{title}</strong>
    </nav>
  );
}

/** Kartu halaman dengan bilah judul biru. */
export function Panel({ title, tools, onBack, padding = 'p-4 sm:p-6', children }: { title: string; tools?: ReactNode; onBack?: () => void; padding?: string; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200/70 dark:bg-slate-800 dark:ring-slate-700">
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 bg-primary-500 px-4 py-1 sm:px-5">
        <div className="flex min-w-0 flex-1 basis-44 items-center gap-2">
          {onBack && <button type="button" aria-label="Kembali" onClick={onBack} className="-ml-2 flex h-10 w-10 items-center justify-center rounded-lg text-white transition-colors hover:bg-white/10"><Icon name="arrow-left" size="xl" /></button>}
          <h1 className="py-1.5 text-base font-semibold leading-snug text-white sm:text-lg">{title}</h1>
        </div>
        <div className="-mr-2 ml-auto flex items-center gap-1 empty:hidden">{tools}</div>
      </div>
      <div className={padding}>{children}</div>
    </div>
  );
}

/** Judul halaman formulir beserta tombol kembali. */
export function FormHeader({ title, description, onBack, badge }: { title: string; description: string; onBack: () => void; badge?: ReactNode }) {
  return (
    <header className="mb-5">
      <div className="flex items-start gap-3">
        <button type="button" onClick={onBack} aria-label="Kembali" className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-primary-200 hover:text-primary-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"><Icon name="arrow-left" size="xl" /></button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">{title}</h1>{badge}</div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{description}</p>
        </div>
      </div>
    </header>
  );
}

const ALERTS = {
  info: { className: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-200', icon: 'information' },
  success: { className: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200', icon: 'check-circle' },
  warning: { className: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200', icon: 'alert' },
} as const;

export function Alert({ type = 'info', children }: { type?: keyof typeof ALERTS; children: ReactNode }) {
  return <div role="note" className={`flex gap-3 rounded-xl border p-4 text-sm leading-relaxed ${ALERTS[type].className}`}><Icon name={ALERTS[type].icon} size="xl" className="mt-0.5" /><div className="min-w-0 flex-1">{children}</div></div>;
}

export function LoadingText({ label = 'Memuat...', className = 'p-10' }: { label?: string; className?: string }) {
  return <div role="status" className={`flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400 ${className}`}><Icon name="loading" size="lg" />{label}</div>;
}

export function EmptyRow({ colSpan, icon = 'database-off', children = 'Data tidak ditemukan' }: { colSpan: number; icon?: IconName; children?: ReactNode }) {
  return <tr><td colSpan={colSpan} className="px-4 py-4 text-center text-slate-500 dark:text-slate-400"><span className="jtl-pin flex flex-wrap items-center justify-center gap-2"><Icon name={icon} size="2xl" className="opacity-50" /> {children}</span></td></tr>;
}

/** Baris kerangka saat data pertama kali dimuat. */
export function SkeletonRows({ columns, rows = 5 }: { columns: number; rows?: number }) {
  return <>{Array.from({ length: rows }, (_, row) => (
    <tr key={row}>{Array.from({ length: columns }, (_, cell) => <td key={cell} className="border-r border-slate-200 px-4 py-4 dark:border-slate-700"><div className="h-4 animate-pulse rounded bg-slate-200 dark:bg-slate-700" /></td>)}</tr>
  ))}</>;
}

/** Tunda tampilan memuat agar respons cepat tidak berkedip. */
export function useSlow(loading: boolean, delay = 300) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!loading) return setSlow(false);
    const timer = window.setTimeout(() => setSlow(true), delay);
    return () => window.clearTimeout(timer);
  }, [loading, delay]);
  return slow;
}

export const thClass = 'border-r border-slate-200 px-4 py-3 text-sm font-semibold tracking-wider text-slate-800 dark:border-slate-700 dark:text-slate-200';
export const tdClass = 'border-r border-slate-200 px-4 py-3 text-sm text-slate-800 dark:border-slate-700 dark:text-slate-200';

/* ── Jendela ────────────────────────────────────────────────────────── */

const MODAL_SIZES = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl', '2xl': 'max-w-6xl', full: 'max-w-[95vw]' };
let modalDepth = 0;

type ModalProps = { open: boolean; title: string; size?: keyof typeof MODAL_SIZES; persistent?: boolean; onClose: () => void; footer?: ReactNode; bodyClass?: string; children: ReactNode };

export function Modal(props: ModalProps) {
  return props.open ? <ModalBox {...props} /> : null;
}

function ModalBox({ title, size = 'md', persistent, onClose, footer, bodyClass = 'p-4 sm:p-6', children }: ModalProps) {
  const id = useId();
  const boxRef = useRef<HTMLDivElement>(null);
  const depth = useRef(0);
  useBackButton(() => { onClose(); return true; }, true);
  useEffect(() => {
    depth.current = ++modalDepth;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!boxRef.current?.contains(document.activeElement)) boxRef.current?.focus();
    return () => {
      modalDepth -= 1;
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  return createPortal(
    <div className="jtl">
      <div className="fixed inset-0 z-[1100] overflow-y-auto" role="presentation">
        <button type="button" tabIndex={-1} aria-label="Tutup" onClick={() => { if (!persistent) onClose(); }} className="fixed inset-0 cursor-default bg-slate-900/50 backdrop-blur-sm" />
        <div className="flex min-h-full items-end justify-center sm:items-center sm:p-4">
          <div ref={boxRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id}
            onKeyDown={event => { if (event.key === 'Escape' && depth.current === modalDepth) { event.stopPropagation(); onClose(); } }}
            className={`relative z-10 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl sm:max-h-[calc(100dvh-2rem)] sm:rounded-2xl bg-white shadow-xl outline-none dark:bg-slate-800 ${MODAL_SIZES[size]}`}>
            <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5 dark:border-slate-700 sm:px-6 sm:py-4">
              <h2 id={id} className="text-lg font-bold text-slate-900 dark:text-white">{title}</h2>
              <button type="button" aria-label="Tutup" onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-lg text-slate-500 sm:size-9 hover:bg-slate-100 dark:hover:bg-slate-700"><Icon name="close" size="xl" /></button>
            </header>
            <div className={`min-h-0 flex-1 overflow-y-auto ${bodyClass}`}>{children}</div>
            {footer && <footer className="flex flex-wrap justify-end gap-2.5 border-t border-slate-200 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 max-sm:[&>button]:min-h-11 max-sm:[&>button]:flex-1 sm:gap-3 sm:px-6 sm:py-4 dark:border-slate-700">{footer}</footer>}
          </div>
        </div>
      </div>
    </div>, document.body);
}

/* ── Halaman daftar ─────────────────────────────────────────────────── */

const PAGE_BUTTON = 'inline-flex h-10 min-w-9 items-center justify-center rounded-md px-1.5 text-[13px] font-medium tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-500 sm:h-9 sm:min-w-9 sm:px-2.5 sm:text-sm';
const PAGE_IDLE = 'bg-slate-100 text-slate-700 hover:bg-primary-100 hover:text-primary-700 dark:bg-slate-700/60 dark:text-slate-200 dark:hover:bg-primary-900/40 dark:hover:text-primary-200';

function pageItems(page: number, last: number): (number | 'kiri' | 'kanan')[] {
  if (last <= 7) return Array.from({ length: last }, (_, index) => index + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, 'kanan', last];
  if (page >= last - 3) return [1, 'kiri', last - 4, last - 3, last - 2, last - 1, last];
  return [1, 'kiri', page - 1, page, page + 1, 'kanan', last];
}

export function PageButtons({ page, last, onChange }: { page: number; last: number; onChange: (page: number) => void }) {
  return (
    <nav aria-label="Halaman data" className="flex flex-wrap items-center gap-0.5 sm:gap-1.5">
      <button type="button" aria-label="Sebelumnya" disabled={page <= 1} onClick={() => onChange(page - 1)} className={`${PAGE_BUTTON} ${PAGE_IDLE} disabled:cursor-not-allowed disabled:opacity-40`}><Icon name="chevron-left" size="lg" /></button>
      {pageItems(page, last).map(item => typeof item === 'number'
        ? <button key={item} type="button" aria-current={item === page ? 'page' : undefined} onClick={() => { if (item !== page) onChange(item); }} className={`${PAGE_BUTTON} ${item === page ? 'bg-primary-600 text-white shadow-sm' : PAGE_IDLE}`}>{item}</button>
        : <button key={item} type="button" aria-label={item === 'kiri' ? 'Lompat 5 halaman ke belakang' : 'Lompat 5 halaman ke depan'} onClick={() => onChange(Math.min(last, Math.max(1, page + (item === 'kiri' ? -5 : 5))))} className={`group ${PAGE_BUTTON} text-slate-500 hover:bg-primary-100 hover:text-primary-700 dark:text-slate-400 dark:hover:bg-primary-900/40 dark:hover:text-primary-200`}><span className="group-hover:hidden">…</span><Icon name={item === 'kiri' ? 'chevron-double-left' : 'chevron-double-right'} size="lg" className="!hidden group-hover:!inline" /></button>)}
      <button type="button" aria-label="Berikutnya" disabled={page >= last} onClick={() => onChange(page + 1)} className={`${PAGE_BUTTON} ${PAGE_IDLE} disabled:cursor-not-allowed disabled:opacity-40`}><Icon name="chevron-right" size="lg" /></button>
    </nav>
  );
}

export function TableFooter({ page, pageSize, total, sizes = [10, 20, 40, 50, 100], onPage, onPageSize }: { page: number; pageSize: number; total: number; sizes?: number[]; onPage: (page: number) => void; onPageSize: (size: number) => void }) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-center gap-4 sm:justify-between">
      <div className="flex items-center gap-2 text-sm text-slate-800 dark:text-slate-200">
        <span>Tampilkan</span>
        <select aria-label="Jumlah baris per halaman" value={pageSize} onChange={event => onPageSize(Number(event.target.value))} className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-500/50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {sizes.map(size => <option key={size}>{size}</option>)}
        </select>
        <span className="text-slate-500 dark:text-slate-400">dari {total.toLocaleString('id-ID')} data</span>
      </div>
      <PageButtons page={page} last={Math.max(1, Math.ceil(total / pageSize))} onChange={onPage} />
    </div>
  );
}

/* ── Langkah dan unggah berkas ──────────────────────────────────────── */

export function Stepper({ steps, current }: { steps: { title: string; icon: IconName }[]; current: number }) {
  return (
    <ol className="flex w-full items-center">
      {steps.map((step, index) => {
        const state = index + 1 < current ? 'complete' : index + 1 === current ? 'active' : 'inactive';
        return (
          <li key={step.title} aria-current={state === 'active' ? 'step' : undefined} className={`flex items-center ${index < steps.length - 1 ? 'flex-1' : ''}`}>
            <div className={`flex items-center gap-3 ${state === 'inactive' ? 'opacity-50' : ''}`}>
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold transition-all duration-200 ${state === 'inactive' ? 'bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-400' : `bg-primary-500 text-white ${state === 'active' ? 'ring-4 ring-primary-100 dark:ring-primary-900/30' : ''}`}`}><Icon name={state === 'complete' ? 'check' : step.icon} size="lg" /></span>
              <span className={`text-sm font-medium ${state === 'inactive' ? 'text-slate-400' : state === 'active' ? 'text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'} ${state === 'active' ? '' : 'max-sm:hidden'}`}>{step.title}</span>
            </div>
            {index < steps.length - 1 && <span className={`mx-2 h-0.5 flex-1 ${index + 1 < current ? 'bg-primary-500' : 'bg-slate-200 dark:bg-slate-700'}`} />}
          </li>
        );
      })}
    </ol>
  );
}

const fileSize = (bytes: number) => bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(2)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Bidang seret-lepas untuk satu berkas. */
export function FileDrop({ file, onChange, accept, maxMB, hint, compact }: { file: File | null; onChange: (file: File | null) => void; accept: string; maxMB: number; hint: string; compact?: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const take = (next: File | undefined) => {
    if (!next) return;
    const extension = `.${next.name.split('.').pop()?.toLowerCase()}`;
    if (!accept.split(',').some(item => item === extension || item === next.type)) return toast('Tipe file tidak didukung', 'error');
    if (next.size > maxMB * 1024 * 1024) return toast(`Ukuran file melebihi batas maksimum ${maxMB} MB`, 'error');
    onChange(next);
  };
  const drop = (event: DragEvent) => { event.preventDefault(); setOver(false); take(event.dataTransfer.files[0]); };
  const icon: IconName = !file ? 'cloud-upload-outline' : file.name.endsWith('.pdf') ? 'file-pdf-box' : file.type.startsWith('image/') ? 'file-image' : 'file-excel';
  return (
    <div role="button" tabIndex={0} aria-label="Pilih file" onClick={() => inputRef.current?.click()} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); inputRef.current?.click(); } }}
      onDragOver={event => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}
      className={`cursor-pointer rounded-lg border-2 border-dashed transition-all duration-200 ${over ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20' : 'border-slate-300 dark:border-slate-600'} ${compact ? 'p-4' : 'p-8'}`}>
      <input ref={inputRef} type="file" accept={accept} className="hidden" onClick={event => event.stopPropagation()} onChange={event => { take(event.target.files?.[0]); event.target.value = ''; }} />
      {file ? (
        <div className="flex items-center justify-center gap-4 rounded-lg">
          <Icon name={icon} size={36} className={icon === 'file-excel' ? 'text-emerald-600' : icon === 'file-pdf-box' ? 'text-red-500' : 'text-primary-500'} />
          <div className="min-w-0 text-left"><p className="truncate font-medium text-slate-800 dark:text-slate-200">{file.name}</p><p className="text-sm text-slate-500">{fileSize(file.size)}</p></div>
          <button type="button" aria-label="Hapus berkas" onClick={event => { event.stopPropagation(); onChange(null); }} className="flex h-8 w-8 items-center justify-center rounded-md text-red-500 hover:bg-red-50"><Icon name="close" /></button>
        </div>
      ) : (
        <div className="flex flex-col items-center text-center"><Icon name={icon} size={compact ? 30 : 48} className="text-slate-400" /><p className="mt-2 text-slate-600 dark:text-slate-400">Seret file ke sini atau klik untuk memilih</p><p className="mt-2 text-xs text-slate-400">{hint}</p></div>
      )}
    </div>
  );
}
