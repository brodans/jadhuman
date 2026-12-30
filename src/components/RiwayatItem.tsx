import type { ReactNode } from 'react';
import { Check, Loader2, Paperclip, Pencil, Trash2 } from 'lucide-react';

type Aksi = 'hapus' | 'setujui';

type Props = {
  nama?: string;
  nip?: string;
  /** Status pengajuan, bila menu ini memakainya. */
  status?: string;
  /** Baris rincian; yang kosong dilewati. */
  rincian: ReactNode[];
  onLihatLampiran?: () => void;
  onEdit: () => void;
  /** Tombol Setujui hanya tampil bila true. */
  bisaDisetujui?: boolean;
  /** Aksi yang sedang menunggu konfirmasi. */
  konfirmasi: Aksi | null;
  onKonfirmasi: (aksi: Aksi | null) => void;
  onJalankan: (aksi: Aksi) => void;
  memproses: boolean;
};

function getStatusColor(status: string): string {
  if (/tolak|reject/i.test(status)) return 'bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200';
  if (/pending|menunggu|diajukan|proses|belum/i.test(status)) return 'bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200';
  if (/setuj|approve/i.test(status)) return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200';
  return 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200';
}

const BUTTON = 'inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold transition-colors disabled:opacity-60 sm:h-9';
const OUTLINE = 'border border-[var(--app-border)] bg-[var(--app-card)] text-[var(--app-fg)] hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)]';

/** Satu baris riwayat di menu Fitur Admin. */
export default function RiwayatItem({ nama, nip, status, rincian, onLihatLampiran, onEdit, bisaDisetujui, konfirmasi, onKonfirmasi, onJalankan, memproses }: Props) {
  return (
    <article className="rounded-xl border border-[var(--app-border)] bg-[var(--app-card)] p-3.5 sm:flex sm:items-start sm:justify-between sm:gap-5 sm:p-4">
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-3 sm:justify-start">
          <h4 className="min-w-0 break-words text-sm font-semibold leading-snug text-[var(--app-fg)]">{nama || '-'}</h4>
          {status && <span className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold leading-4 ${getStatusColor(status)}`}>{status}</span>}
        </div>
        <div className="mt-1 space-y-0.5 text-[13px] leading-relaxed text-[var(--app-muted-fg)]">
          <p className="tabular-nums">NIP {nip || '-'}</p>
          {rincian.filter(Boolean).map((baris, i) => <p key={i} className="line-clamp-2 break-words">{baris}</p>)}
        </div>
      </div>

      <div className={`mt-3 shrink-0 gap-2 sm:mt-0 sm:flex sm:justify-end ${bisaDisetujui && onLihatLampiran && !konfirmasi ? 'grid grid-cols-2' : 'flex flex-wrap'}`}>
        {konfirmasi ? (
          <>
            <button type="button" onClick={() => onKonfirmasi(null)} disabled={memproses} className={`${BUTTON} ${OUTLINE} flex-1 sm:flex-none`}>Batal</button>
            <button
              type="button"
              onClick={() => onJalankan(konfirmasi)}
              disabled={memproses}
              className={`${BUTTON} flex-1 text-white sm:flex-none ${konfirmasi === 'hapus' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-700 hover:bg-emerald-800'}`}
            >
              {memproses && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {konfirmasi === 'hapus' ? (memproses ? 'Menghapus...' : 'Ya, hapus') : (memproses ? 'Menyetujui...' : 'Ya, setujui')}
            </button>
          </>
        ) : (
          <>
            {onLihatLampiran && <button type="button" onClick={onLihatLampiran} className={`${BUTTON} ${OUTLINE}`}><Paperclip className="size-4" aria-hidden="true" /> Lampiran</button>}
            {bisaDisetujui && <button type="button" onClick={() => onKonfirmasi('setujui')} className={`${BUTTON} bg-emerald-700 text-white hover:bg-emerald-800`}><Check className="size-4" aria-hidden="true" /> Setujui</button>}
            <button type="button" onClick={onEdit} className={`${BUTTON} ${OUTLINE}`}><Pencil className="size-3.5" aria-hidden="true" /> Edit</button>
            <button type="button" onClick={() => onKonfirmasi('hapus')} aria-label={`Hapus riwayat ${nama || ''}`} className={`${BUTTON} border border-rose-200 bg-[var(--app-card)] text-rose-700 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-500/10`}><Trash2 className="size-3.5" aria-hidden="true" /> Hapus</button>
          </>
        )}
      </div>
    </article>
  );
}
