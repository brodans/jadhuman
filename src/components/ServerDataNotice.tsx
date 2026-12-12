import { AlertCircle, Home, RefreshCw } from 'lucide-react';
import { useAppContext } from '../context/AppContext';

type Props = {
  title?: string;
  message?: string;
};

export default function ServerDataNotice({
  title = 'Data akun server belum siap',
  message = 'Menu ini membutuhkan data pegawai dari server. Buka Beranda untuk memuat ulang sesi server, lalu coba buka menu ini lagi.',
}: Props) {
  const { setActivePage } = useAppContext();

  return (
    <div className="w-full">
      <div className="rounded-3xl border border-amber-200/70 dark:border-amber-800/40 bg-amber-50/70 dark:bg-amber-950/20 p-6 sm:p-8 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100">{title}</h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{message}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActivePage('tabLogin')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
              >
                <Home className="w-4 h-4" />
                Ke Beranda
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                Muat Ulang
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
