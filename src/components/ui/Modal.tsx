import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  maxWidth?: string;
  footer?: ReactNode;
}

export default function Modal({ open, onClose, title, subtitle, children, maxWidth = 'max-w-lg', footer }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const prevOverflow = document.body.style.overflow;
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="modal-layer fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="absolute inset-0 bg-slate-950/45 backdrop-blur-[3px]" onClick={onClose} />
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={`relative w-full ${maxWidth} max-h-[88dvh] overflow-hidden rounded-2xl border border-[var(--app-border)] bg-[var(--app-card)] shadow-[0_18px_44px_-14px_rgba(3,55,102,0.35)] flex flex-col`}
          >
            {(title || subtitle) && (
              <div className="flex items-start justify-between gap-3 border-b border-[var(--app-border)] px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  {title && <h3 className="text-[15px] font-bold leading-snug tracking-[-0.01em] text-[var(--app-fg)]">{title}</h3>}
                  {subtitle && <p className="mt-0.5 text-xs leading-relaxed text-[var(--app-muted-fg)]">{subtitle}</p>}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup"
                  className="-mr-1 -mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
            <div className="flex-1 overflow-y-auto px-4 py-4 custom-scrollbar sm:px-5">{children}</div>
            {footer && <div className="border-t border-[var(--app-border)] bg-slate-50/60 px-4 py-3 dark:bg-slate-900/20 sm:px-5">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
