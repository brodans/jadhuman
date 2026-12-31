import { useEffect, useMemo, useState } from 'react';
import { readRow } from '../lib/api';
import { GuideBadge, GuideFiles } from '../components/GuideParts';
import Icon from '../components/Icon';
import { LoadingText } from '../components/ui';
import { GUIDE, isSafeLink, listOf, markSeen, sanitizeHtml, youtubeEmbed, type GuideFile, type GuideLink } from '../data/guide';
import type { Row } from '../types';

export const longDate = (value: unknown) => { const date = new Date(String(value)); return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }); };

export default function PanduanDetail({ id, manage, onBack, onEdit }: { id: string; manage: boolean; onBack: () => void; onEdit: () => void }) {
  const [guide, setGuide] = useState<Row | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    readRow(`${GUIDE}/${encodeURIComponent(id)}`).then(row => { if (active) { setGuide(row); markSeen(id); } }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [id]);
  const html = useMemo(() => sanitizeHtml(String(guide?.isi || '')), [guide]);
  if (failed) return <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white px-4 py-20 text-center dark:border-slate-700 dark:bg-slate-800"><Icon name="file-remove-outline" size={48} className="mx-auto !block text-slate-300 dark:text-slate-600" /><p className="mt-2 font-medium text-slate-600 dark:text-slate-300">Informasi ini tidak tersedia untuk Anda</p><button type="button" onClick={onBack} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-700"><Icon name="arrow-left" /> Kembali ke daftar</button></div>;
  if (!guide) return <LoadingText />;

  const links = listOf<GuideLink>(guide.listTautan);
  const videos = links.filter(link => youtubeEmbed(link.url));
  const others = links.filter(link => !youtubeEmbed(link.url) && isSafeLink(link.url));
  const files = listOf<GuideFile>(guide.listLampiran);
  const heading = 'mb-3 text-sm font-bold text-slate-800 dark:text-slate-100';
  const block = 'mt-6 border-t border-slate-100 pt-5 dark:border-slate-700';
  return (
    <div className="mx-auto w-full max-w-4xl pb-10">
      <div className="mb-5 flex items-start gap-3">
        <button type="button" aria-label="Kembali" onClick={onBack} className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-primary-200 hover:text-primary-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"><Icon name="arrow-left" size="xl" /></button>
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-1.5"><GuideBadge value={guide.jenis} /><GuideBadge value={guide.prioritas} />{manage && <GuideBadge value={guide.status} />}{!!guide.disematkan && <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400"><Icon name="pin" size="sm" /> Disematkan</span>}</div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{String(guide.judul)}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">{!!guide.tglTerbit && <span><Icon name="calendar-outline" size="sm" /> {longDate(guide.tglTerbit)}</span>}{!!guide.kategori && <span><Icon name="tag-outline" size="sm" /> {String(guide.kategori)}</span>}{!!guide.createdBy && <span><Icon name="account-outline" size="sm" /> {String(guide.createdBy)}</span>}<span><Icon name="eye-outline" size="sm" /> {String(guide.jumlahDilihat ?? 0)} kali dibaca</span></div>
        </div>
        {manage && <button type="button" onClick={onEdit} className="flex min-h-10 shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:border-primary-200 hover:text-primary-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"><Icon name="pencil-outline" /> Ubah</button>}
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800/60"><span className="font-medium text-slate-600 dark:text-slate-300">Ditujukan kepada:</span>{guide.semuaInstansi ? <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-medium text-primary-700 dark:bg-primary-950/50 dark:text-primary-300"><Icon name="earth" size="xs" /> Semua OPD</span> : listOf<Row>(guide.listInstansi).map(item => <span key={String(item.kodeInstansi)} className="rounded-full bg-white px-2.5 py-0.5 text-xs text-slate-600 shadow-sm dark:bg-slate-700 dark:text-slate-300">{String(item.namaInstansi || item.kodeInstansi)}</span>)}</div>
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800 sm:p-7">
        {videos.map(link => <div key={link.url} className="mb-5">{link.judul && <h2 className="mb-2 font-semibold text-slate-800 dark:text-slate-100">{link.judul}</h2>}<div className="relative w-full overflow-hidden rounded-xl bg-slate-900 pt-[56.25%]"><iframe src={youtubeEmbed(link.url)} title={link.judul || 'Video panduan'} className="absolute inset-0 h-full w-full" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen /></div></div>)}
        {html ? <div className="panduan-isi text-slate-700 dark:text-slate-200" dangerouslySetInnerHTML={{ __html: html }} /> : !videos.length && <p className="text-sm italic text-slate-400">Belum ada isi teks.</p>}
        {others.length > 0 && <div className={block}><h2 className={heading}>Tautan</h2><div className="flex flex-wrap gap-2">{others.map(link => <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-primary-300 hover:text-primary-600 dark:border-slate-700 dark:text-slate-200"><Icon name={link.jenis === 'DRIVE' ? 'google-drive' : 'link-variant'} size="lg" className={link.jenis === 'DRIVE' ? 'text-emerald-600' : 'text-slate-400'} /><span className="truncate">{link.judul || link.url}</span><Icon name="open-in-new" size="xs" className="text-slate-400" /></a>)}</div></div>}
        {files.length > 0 && <div className={block}><h2 className={heading}>Lampiran ({files.length})</h2><GuideFiles files={files} /></div>}
      </article>
    </div>
  );
}
