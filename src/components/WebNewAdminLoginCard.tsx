import { useState } from 'react';
import { Eye, EyeOff, Loader2, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import Alert from './ui/Alert';
import type { WebNewSession } from '../lib/webnewApi';
export type { WebNewSession };

type Props = {
  session: WebNewSession | null;
  username: string;
  password: string;
  captchaAnswer: string;
  captchaImg: string;
  loadingCaptcha: boolean;
  loadingLogin: boolean;
  loginError: string;
  onUsernameChange: (v: string) => void;
  onPasswordChange: (v: string) => void;
  onCaptchaAnswerChange: (v: string) => void;
  onRefreshCaptcha: () => void;
  onLogin: () => void;
  onLogout: () => void;
};

export default function WebNewAdminLoginCard({
  session,
  username,
  password,
  captchaAnswer,
  captchaImg,
  loadingCaptcha,
  loadingLogin,
  loginError,
  onUsernameChange,
  onPasswordChange,
  onCaptchaAnswerChange,
  onRefreshCaptcha,
  onLogin,
  onLogout,
}: Props) {
  const [showPassword, setShowPassword] = useState(false);

  if (session) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-[var(--app-border)] bg-slate-50 p-3 sm:px-4 dark:bg-slate-900/40">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
          <ShieldCheck className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-[var(--app-fg)]">{session.fullname || session.username}</p>
          <p className="truncate text-xs text-[var(--app-muted-fg)]">Web admin aktif, {session.roleName}{session.kodeInstansi ? ` (${session.kodeInstansi})` : ''}</p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-rose-200 bg-[var(--app-card)] px-3 text-[13px] font-semibold text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-500/10"
        >
          <LogOut className="size-4" aria-hidden="true" /> Keluar
        </button>
      </div>
    );
  }

  return (
    <div className="bg-slate-50 dark:bg-slate-900/40 p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-700">
      <div className="mb-4 flex items-start gap-3">
        <div className="shrink-0 w-10 h-10 rounded-xl bg-sky-100 dark:bg-sky-900/30 flex items-center justify-center text-sky-700 dark:text-sky-300">
          <ShieldCheck className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Login Web Admin</h3>
          <p className="text-xs text-[var(--app-muted-fg)] mt-0.5">Menu ini memakai akun admin web presensi.</p>
        </div>
      </div>

        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => onUsernameChange(e.target.value)}
                className="w-full h-11 px-3.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 text-slate-900 dark:text-white placeholder:text-slate-400"
                placeholder="Masukkan username"
                autoComplete="off"
                name="jadhuman_webadmin_username"
                spellCheck={false}
                autoCapitalize="none"
                autoCorrect="off"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => onPasswordChange(e.target.value)}
                  className="w-full h-11 px-3.5 pr-11 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 text-slate-900 dark:text-white placeholder:text-slate-400"
                  placeholder="Masukkan password"
                  autoComplete="new-password"
                  name="jadhuman_webadmin_password"
                  spellCheck={false}
                  autoCapitalize="none"
                  autoCorrect="off"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-700 transition-colors"
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400">Captcha</label>
                <button type="button" onClick={onRefreshCaptcha} className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 hover:text-sky-700 transition-colors">
                  <RefreshCw className={`w-3 h-3 ${loadingCaptcha ? 'animate-spin' : ''}`} /> Refresh
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-[150px_minmax(0,1fr)] md:grid-cols-1 xl:grid-cols-[160px_minmax(0,1fr)] gap-2.5 sm:gap-3 items-stretch">
                <div className="h-11 rounded-xl border border-slate-200 dark:border-slate-600 bg-white overflow-hidden flex items-center justify-center px-2">
                  {loadingCaptcha ? (
                    <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
                  ) : captchaImg ? (
                    <img src={captchaImg} alt="Captcha" className="w-full h-full object-contain" />
                  ) : (
                    <span className="text-[11px] text-slate-400">Captcha</span>
                  )}
                </div>
                <input
                  type="text"
                  value={captchaAnswer}
                  onChange={(e) => onCaptchaAnswerChange(e.target.value)}
                  className="min-w-0 w-full h-11 px-3.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 text-slate-900 dark:text-white placeholder:text-slate-400"
                  placeholder="Ketik kode captcha"
                  autoComplete="one-time-code"
                  name="jadhuman_webadmin_captcha"
                  inputMode="text"
                  spellCheck={false}
                  autoCapitalize="none"
                  autoCorrect="off"
                />
              </div>
            </div>

            <div>
              {loginError ? (
                <Alert tone="error" className="mb-3">{loginError}</Alert>
              ) : <div className="hidden md:block mb-3 h-[42px]" aria-hidden="true" />}
              <button
                type="button"
                onClick={onLogin}
                disabled={loadingLogin}
                className="w-full h-11 inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold disabled:opacity-60 transition-colors"
              >
                {loadingLogin ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {loadingLogin ? 'Memproses...' : 'Login Web Admin'}
              </button>
            </div>
          </div>
        </div>
    </div>
  );
}
