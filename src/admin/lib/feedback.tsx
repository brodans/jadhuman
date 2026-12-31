import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { errorMessage } from './api';
import Icon from '../components/Icon';

type ToastKind = 'success' | 'error' | 'warning' | 'info';
type Toast = { id: number; kind: ToastKind; message: string };
type Dialog = {
  icon?: 'question' | 'warning';
  title: string;
  text?: string;
  confirmText: string;
  danger?: boolean;
  input?: { type: 'text' | 'password'; validate: (value: string) => string };
  resolve: (value: string | null) => void;
};

let toasts: Toast[] = [];
let dialog: Dialog | null = null;
let nextId = 1;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const emit = () => listeners.forEach(listener => listener());

const dismiss = (id: number) => { toasts = toasts.filter(item => item.id !== id); emit(); };

/** Pemberitahuan singkat di kanan atas. */
export function toast(message: string, kind: ToastKind = 'success') {
  const id = nextId++;
  toasts = [...toasts.filter(item => item.message !== message), { id, kind, message }];
  emit();
  window.setTimeout(() => dismiss(id), kind === 'error' ? 7000 : 4000);
}

export const toastError = (error: unknown, fallback?: string) => toast(errorMessage(error, fallback), 'error');

const open = (options: Omit<Dialog, 'resolve'>) => new Promise<string | null>(resolve => {
  dialog?.resolve(null);
  dialog = { ...options, resolve };
  emit();
});

export const confirmAction = async (title: string, text?: string) =>
  (await open({ icon: 'question', title, text, confirmText: 'Ya, Lanjutkan' })) !== null;

export const confirmDelete = async (name?: string, options: { title?: string; text?: string; confirmText?: string } = {}) =>
  (await open({
    icon: 'warning',
    danger: true,
    title: options.title || 'Hapus Data?',
    text: options.text || (name ? `Apakah Anda yakin ingin menghapus ${name} ini?` : 'Apakah Anda yakin menghapus data ini?'),
    confirmText: options.confirmText || 'Ya, Hapus',
  })) !== null;

export const promptValue = (title: string, options: { required?: boolean; inputType?: 'text' | 'password'; pattern?: string; patternMessage?: string } = {}) =>
  open({
    title,
    confirmText: 'Ya, Lanjutkan',
    input: {
      type: options.inputType || 'text',
      validate: value => options.required && !value ? `${title} wajib diisi`
        : value && options.pattern && !new RegExp(options.pattern).test(value) ? options.patternMessage || 'Format tidak sesuai' : '',
    },
  });

const KINDS = {
  success: { className: 'bg-emerald-600', icon: 'check-circle' },
  error: { className: 'bg-red-600', icon: 'close-circle' },
  warning: { className: 'bg-amber-500', icon: 'alert' },
  info: { className: 'bg-blue-600', icon: 'information' },
} as const;

function DialogBox({ current }: { current: Dialog }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const confirmRef = useRef<HTMLButtonElement>(null);
  const close = (result: string | null) => { dialog = null; emit(); current.resolve(result); };
  const submit = () => {
    const input = value.trim();
    const problem = current.input?.validate(input) || '';
    if (problem) setError(problem);
    else close(input);
  };
  useEffect(() => {
    if (!current.input) confirmRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  return (
    <div className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/40 p-4" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) close(null); }}>
      <form role="alertdialog" aria-modal="true" aria-labelledby="jtl-dialog-title" onSubmit={event => { event.preventDefault(); submit(); }}
        className="w-full max-w-lg rounded-md bg-white px-6 pb-6 pt-8 text-center shadow-xl dark:bg-slate-800">
        {current.icon && (
          <div aria-hidden="true" className={`mx-auto mb-5 grid size-20 place-items-center rounded-full border-4 text-5xl font-light ${current.icon === 'warning' ? 'border-amber-300 text-amber-400' : 'border-sky-200 text-sky-400'}`}>
            {current.icon === 'warning' ? '!' : '?'}
          </div>
        )}
        <h2 id="jtl-dialog-title" className="whitespace-pre-line text-2xl font-semibold leading-snug text-slate-700 dark:text-white">{current.title}</h2>
        {current.text && <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-300">{current.text}</p>}
        {current.input && (
          <div className="mt-5 text-left">
            <input autoFocus aria-label={current.title} type={current.input.type} autoComplete={current.input.type === 'password' ? 'new-password' : 'off'} value={value}
              onChange={event => { setValue(event.target.value); setError(''); }} className="input-base" />
            {error && <p role="alert" className="mt-2 flex items-center gap-2 bg-slate-100 px-3 py-2 text-sm text-slate-700 dark:bg-slate-700 dark:text-slate-200"><Icon name="alert-circle" size="lg" className="text-red-500" />{error}</p>}
          </div>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <button type="button" onClick={() => close(null)} className="rounded bg-slate-500 px-5 py-2.5 text-base font-medium text-white hover:bg-slate-600">Batal</button>
          <button ref={confirmRef} type="submit" className={`rounded px-5 py-2.5 text-base font-medium text-white ${current.danger ? 'bg-red-500 hover:bg-red-600' : 'bg-primary-600 hover:bg-primary-700'}`}>{current.confirmText}</button>
        </div>
      </form>
    </div>
  );
}

/** Tempat pemberitahuan dan dialog konfirmasi; dipasang sekali pada kerangka halaman admin. */
export function FeedbackHost() {
  const list = useSyncExternalStore(subscribe, () => toasts);
  const current = useSyncExternalStore(subscribe, () => dialog);
  return createPortal(
    <div className="jtl">
      {current && <DialogBox key={current.title} current={current} />}
      <div className="fixed right-4 top-20 z-[1400] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-3" aria-live="polite">
        {list.map(item => (
          <button key={item.id} type="button" onClick={() => dismiss(item.id)} className={`flex items-start gap-3 rounded-xl p-4 text-left text-white shadow-xl ${KINDS[item.kind].className}`}>
            <Icon name={KINDS[item.kind].icon} size="xl" />
            <span className="min-w-0 flex-1 break-words text-sm font-medium">{item.message}</span>
          </button>
        ))}
      </div>
    </div>, document.body);
}
