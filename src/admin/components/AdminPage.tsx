import type { ReactNode } from 'react';
import WebNewAdminLoginCard from '../../components/WebNewAdminLoginCard';
import { saveWebNewSession } from '../../lib/webnewApi';
import '../styles/admin.css';
import { FeedbackHost } from '../lib/feedback';
import { useWebNewLogin, useWebNewSession } from '../lib/session';
import Icon from './Icon';
import { Breadcrumb } from './ui';

/** Kerangka halaman Fitur Admin: tema web admin, akun yang dipakai, dan pintu login bila sesi belum ada. */
export default function AdminPage({ section, title, children }: { section?: string; title: string; children: ReactNode }) {
  const session = useWebNewSession();
  const login = useWebNewLogin(!session);
  return (
    <div className="jtl w-full space-y-4">
      <FeedbackHost />
      <div className="flex min-h-9 items-center justify-between gap-3">
        <Breadcrumb section={section} title={title} />
        {session && (
          <div className="flex shrink-0 items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-1.5 shadow-sm dark:border-slate-700 dark:bg-slate-800" title={`Web admin: ${session.fullname || session.username} (${session.roleName})`}>
            <span className="grid size-7 place-items-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"><Icon name="account-check-outline" /></span>
            <span className="max-w-24 truncate text-xs font-semibold text-slate-700 dark:text-slate-200 sm:max-w-48">{session.fullname || session.username}</span>
            <button type="button" title="Keluar dari web admin" aria-label="Keluar dari web admin" onClick={() => saveWebNewSession(null)} className="grid size-8 place-items-center rounded-full text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/40"><Icon name="logout" /></button>
          </div>
        )}
      </div>
      {session ? children : <div className="mx-auto max-w-4xl lg:pt-6"><WebNewAdminLoginCard session={null} {...login} /></div>}
    </div>
  );
}
