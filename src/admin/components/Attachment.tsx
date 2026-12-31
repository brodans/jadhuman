import { attachmentSources, useAttachment } from '../lib/lampiran';
import type { IconName } from '../data/icons';
import Icon from './Icon';
import { LoadingText, Modal } from './ui';

/** Lampiran tertanam di jendela rincian: gambar atau PDF, dengan tombol buka di tab baru. */
export function AttachmentView({ value, label, onZoom }: { value: unknown; label: string; onZoom: () => void }) {
  const { file, loading, error } = useAttachment(attachmentSources(value));
  if (!value) return <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/30 dark:text-slate-400">Tidak ada lampiran</div>;
  const icon: IconName = file?.kind === 'pdf' ? 'file-pdf-box' : file?.kind === 'image' ? 'image' : 'paperclip';
  const image = file?.kind === 'image';
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/30">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-700">
        <span className="inline-flex min-w-0 items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300"><Icon name={icon} /><span className="min-w-0 truncate">{label}</span></span>
        {file && (image
          ? <button type="button" onClick={onZoom} className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:underline dark:text-primary-400"><Icon name="magnify-plus-outline" size="sm" />Perbesar</button>
          : <a href={file.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:underline dark:text-primary-400"><Icon name="open-in-new" size="sm" />Buka di tab baru</a>)}
      </div>
      {loading ? <LoadingText label="Memuat lampiran..." className="p-4" />
        : !file ? <p className="p-4 text-sm text-slate-500">{error || 'Lampiran tidak dapat dimuat'}</p>
        : image ? <button type="button" aria-label="Perbesar lampiran" onClick={onZoom} className="flex w-full justify-center p-3"><img src={file.url} alt={label} className="max-h-[420px] max-w-full rounded-lg object-contain" /></button>
        : file.kind === 'pdf' ? <iframe src={file.url} title={label} className="h-[420px] w-full bg-white sm:h-[520px]" />
        : <p className="p-4 text-sm text-slate-500">Pratinjau tidak tersedia untuk berkas .{file.ext || 'ini'}. Buka di tab baru untuk mengunduhnya.</p>}
    </div>
  );
}

export type PreviewTarget = { value: unknown; title: string; external?: boolean };

/** Pratinjau lampiran satu layar. */
export function PreviewModal({ target, onClose }: { target: PreviewTarget | null; onClose: () => void }) {
  return <Modal open={!!target} title={target?.title || 'Foto'} size="xl" onClose={onClose}>{target && <PreviewBody target={target} />}</Modal>;
}

function PreviewBody({ target }: { target: PreviewTarget }) {
  const { file, loading, error } = useAttachment(attachmentSources(target.value, target.external));
  if (loading) return <LoadingText label="Memuat lampiran..." />;
  if (!file) return <div className="flex flex-col items-center gap-2 px-4 py-10 text-sm text-slate-500 dark:text-slate-400"><Icon name="image-off-outline" size="3xl" />{error || 'Berkas tidak tersedia atau sudah dihapus'}</div>;
  if (file.kind === 'image') return <div className="flex justify-center"><img src={file.url} alt={target.title} className="max-h-[70vh] w-auto rounded-xl object-contain" /></div>;
  if (file.kind === 'pdf') return <iframe src={file.url} title={target.title} className="h-[70vh] w-full rounded-xl bg-white" />;
  return <div className="py-10 text-center text-sm text-slate-500"><p>Pratinjau tidak tersedia untuk jenis berkas ini.</p><a href={file.url} download={`lampiran.${file.ext || 'bin'}`} className="mt-3 inline-block font-semibold text-primary-600 hover:underline">Unduh berkas</a></div>;
}
