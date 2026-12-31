import { useState } from 'react';
import { toastError } from '../lib/feedback';
import { fileLook, openGuideFile, type GuideFile } from '../data/guide';
import type { IconName } from '../data/icons';
import Icon from './Icon';

const PLAIN = 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300';
const LOOKS: Record<string, [label: string, className: string, icon: IconName]> = {
  PANDUAN: ['Panduan', 'bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300', 'book-open-page-variant'],
  PENGUMUMAN: ['Pengumuman', 'bg-violet-100 text-violet-700 dark:bg-violet-900/50 dark:text-violet-300', 'bullhorn-outline'],
  DRAFT: ['Draft', PLAIN, 'file-document-edit-outline'],
  TERBIT: ['Terbit', 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300', 'check-circle-outline'],
  ARSIP: ['Arsip', 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300', 'archive-outline'],
  PENTING: ['Penting', 'bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-300', 'alert-outline'],
  MENDESAK: ['Mendesak', 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300', 'alert-decagram-outline'],
};
/** Lencana jenis, status, atau prioritas; prioritas normal tidak ditampilkan. */
export function GuideBadge({ value, small }: { value: unknown; small?: boolean }) {
  const look = LOOKS[String(value)];
  if (!look) return null;
  return <span className={`inline-flex items-center gap-1 rounded-full font-medium ${small ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-xs'} ${look[1]}`}><Icon name={look[2]} size="xs" /> {look[0]}</span>;
}

const sizeText = (bytes = 0) => bytes <= 0 ? '' : bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
export function GuideFiles({ files, onRemove }: { files: GuideFile[]; onRemove?: (index: number) => void }) {
  const [opening, setOpening] = useState('');
  const open = async (file: GuideFile) => { setOpening(file.pathBerkas); try { await openGuideFile(file); } catch (error) { toastError(error); } finally { setOpening(''); } };
  return <ul className="space-y-2">{files.map((file, index) => {
    const [icon, color] = fileLook(file.namaBerkas);
    const size = sizeText(Number(file.ukuran) || 0);
    return (
      <li key={file.pathBerkas} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 transition hover:border-primary-200 dark:border-slate-700 dark:bg-slate-800">
        <Icon name={icon} size="2xl" className={color} />
        <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{file.namaBerkas}</p>{size && <p className="text-xs text-slate-500 dark:text-slate-400">{size}</p>}</div>
        {onRemove ? <button type="button" title="Hapus lampiran" aria-label={`Hapus lampiran ${file.namaBerkas}`} onClick={() => onRemove(index)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-900/30"><Icon name="delete-outline" size="lg" /></button>
          : <button type="button" disabled={!!opening} onClick={() => void open(file)} className="flex shrink-0 items-center gap-1.5 rounded-lg bg-primary-50 px-3 py-1.5 text-xs font-semibold text-primary-700 transition hover:bg-primary-100 disabled:opacity-60 dark:bg-primary-950/50 dark:text-primary-300"><Icon name={opening === file.pathBerkas ? 'loading' : 'download'} /> Buka</button>}
      </li>
    );
  })}</ul>;
}
