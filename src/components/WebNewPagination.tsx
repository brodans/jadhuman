import { ChevronLeft, ChevronRight } from 'lucide-react';

type Props = {
  page: number;
  pageSize: number;
  total: number | null;
  itemCount: number;
  loading?: boolean;
  onPageChange: (page: number) => void;
};

export default function WebNewPagination({ page, pageSize, total, itemCount, loading, onPageChange }: Props) {
  const totalPages = total !== null ? Math.max(1, Math.ceil(total / Math.max(1, pageSize))) : null;
  const canPrev = page > 1;
  const canNext = totalPages !== null ? page < totalPages : itemCount >= pageSize;

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2">
      <p className="text-[11px] text-slate-500">
        {total !== null
          ? `Menampilkan ${itemCount} data (hal. ${page}${totalPages ? `/${totalPages}` : ''}, total ${total})`
          : `Menampilkan ${itemCount} data (hal. ${page})`}
      </p>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => onPageChange(page - 1)} disabled={!canPrev || loading} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50">
          <ChevronLeft className="w-3.5 h-3.5" /> Prev
        </button>
        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 min-w-[52px] text-center">{page}{totalPages ? ` / ${totalPages}` : ''}</span>
        <button type="button" onClick={() => onPageChange(page + 1)} disabled={!canNext || loading} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50">
          Next <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
