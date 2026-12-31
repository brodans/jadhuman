import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Eye, EyeOff, KeyRound, Loader2, LogIn, LogOut, RefreshCw, ShieldCheck, UserRound } from 'lucide-react';
import AdminPeacockIcon from './icons/AdminPeacockIcon';
import Alert from './ui/Alert';
import type { WebNewSession } from '../lib/webnewApi';
import { pegawaiSearchData } from '../lib/pegawaiData';
export type { WebNewSession };

const INPUT = 'h-12 w-full min-w-0 rounded-xl border border-[var(--app-border)] bg-[var(--app-card)] text-base font-medium text-[var(--app-fg)] outline-none transition-[border-color,box-shadow] placeholder:font-normal placeholder:text-slate-400 focus:border-[var(--app-primary)] focus:ring-4 focus:ring-[var(--app-primary)]/15 sm:text-sm';

function Field({ id, label, icon, children }: { id: string; label: string; icon: ReactNode; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-semibold text-[var(--app-fg)]">{label}</label>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-0 z-10 grid w-11 place-items-center text-[var(--app-muted-fg)]" aria-hidden="true">{icon}</span>
        {children}
      </div>
    </div>
  );
}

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
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [showRecommendations, setShowRecommendations] = useState(false);
  const pegawaiIndexRef = useRef<any[] | null>(null);
  const suggestWrapRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const captchaRef = useRef<HTMLInputElement>(null);
  // Setelah login gagal, captcha berganti: langsung siap diketik ulang.
  const ready = useRef(false);
  ready.current = !!username && !!password;
  useEffect(() => { if (captchaImg && ready.current) captchaRef.current?.focus(); }, [captchaImg]);

  const loadPegawaiIndex = async () => {
    if (!pegawaiIndexRef.current) pegawaiIndexRef.current = await pegawaiSearchData.load();
    return pegawaiIndexRef.current;
  };

  const handleUsernameChange = async (val: string) => {
    onUsernameChange(val);
    const q = val.trim();
    if (q.length < 2) { setRecommendations([]); setShowRecommendations(false); return; }
    try {
      const idx = (await loadPegawaiIndex()) ?? [];
      const ql = q.toLowerCase();
      const filtered = idx.filter((p: any) => String(p.nip || '').toLowerCase().includes(ql) || String(p.nama || '').toLowerCase().includes(ql)).slice(0, 6);
      setRecommendations(filtered);
      setShowRecommendations(filtered.length > 0);
    } catch {
      setRecommendations([]);
      setShowRecommendations(false);
    }
  };

  const selectRecommendation = (p: any) => {
    onUsernameChange(String(p.nip || p.nama || ''));
    setShowRecommendations(false);
  };

  useEffect(() => {
    if (!showRecommendations) return;
    const close = (e: MouseEvent) => { if (suggestWrapRef.current && !suggestWrapRef.current.contains(e.target as Node)) setShowRecommendations(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [showRecommendations]);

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
    <section aria-labelledby={`${id}-title`} className="@container overflow-hidden rounded-2xl border border-[var(--app-border)] bg-[var(--app-card)] shadow-[0_18px_44px_-28px_rgba(3,55,102,0.45)]">
      <div className="grid @3xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="relative isolate flex items-center gap-3.5 overflow-hidden bg-[#033766] p-4 text-white @lg:p-6 @3xl:flex-col @3xl:items-start @3xl:justify-between @3xl:gap-10 @3xl:p-8">
          <AdminPeacockIcon className="absolute -right-8 -top-6 -z-10 h-48 w-auto text-white/[0.06] @3xl:-bottom-14 @3xl:-right-16 @3xl:top-auto @3xl:h-96" />
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-white/15 bg-white/10 @3xl:size-16"><AdminPeacockIcon className="h-7 w-auto @3xl:h-10" /></span>
          <div className="min-w-0">
            <h2 id={`${id}-title`} className="text-lg font-bold leading-tight tracking-tight text-white @3xl:text-2xl">Masuk Web Admin</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-white/80 @3xl:mt-2.5 @3xl:text-sm">Gunakan akun admin web presensi. Satu kali masuk untuk semua fitur admin.</p>
          </div>
        </div>

        <form className="space-y-4 p-4 @lg:p-6 @3xl:p-8" noValidate onSubmit={event => { event.preventDefault(); if (!loadingLogin) onLogin(); }}>
          {loginError && <Alert tone="error">{loginError}</Alert>}
          <Field id={`${id}-user`} label="Username" icon={<UserRound className="size-4.5" />}>
            <div ref={suggestWrapRef} className="relative">
              <input
                id={`${id}-user`}
                type="text"
                name="jadhuman_webadmin_username"
                value={username}
                onChange={event => void handleUsernameChange(event.target.value)}
                onFocus={() => { if (recommendations.length > 0) setShowRecommendations(true); }}
                placeholder="Cari NIP/nama atau ketik username"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="next"
                className={`${INPUT} pl-11 pr-3.5`}
              />
              {showRecommendations && recommendations.length > 0 && (
                <div className="absolute z-20 mt-2 w-full overflow-auto rounded-2xl border border-[var(--app-border)] bg-[var(--app-card)] p-1.5 shadow-xl max-h-56">
                  {recommendations.map((p: any, i: number) => (
                    <button
                      key={`${p.nip || p.nama || i}-${i}`}
                      type="button"
                      onMouseDown={(e) => { e.preventDefault(); selectRecommendation(p); }}
                      className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-700/60"
                    >
                      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary-50 text-primary-600 dark:bg-primary-500/10 dark:text-primary-300">
                        <UserRound className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-[var(--app-fg)]">{p.nama || '-'}</span>
                        <span className="block truncate text-[11px] text-[var(--app-muted-fg)]">{p.nip || '-'}{p.unor || p.nama_unit_kerja ? ` • ${p.unor || p.nama_unit_kerja}` : ''}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </Field>
          <Field id={`${id}-pass`} label="Password" icon={<KeyRound className="size-4.5" />}>
            <input id={`${id}-pass`} type={showPassword ? 'text' : 'password'} name="jadhuman_webadmin_password" value={password} onChange={event => onPasswordChange(event.target.value)} placeholder="Password web admin" autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" className={`${INPUT} pl-11 pr-12`} />
            <button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'} aria-pressed={showPassword} className="absolute inset-y-0 right-0.5 grid w-11 place-items-center rounded-xl text-[var(--app-muted-fg)] transition-colors hover:text-[var(--app-primary)]">
              {showPassword ? <EyeOff className="size-4.5" aria-hidden="true" /> : <Eye className="size-4.5" aria-hidden="true" />}
            </button>
          </Field>

          <div>
            <label htmlFor={`${id}-captcha`} className="mb-1.5 block text-[13px] font-semibold text-[var(--app-fg)]">Kode captcha</label>
            <div className="grid grid-cols-1 gap-2.5 @md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] @md:items-center">
              <div className="flex min-w-0 items-stretch overflow-hidden rounded-xl border border-[var(--app-border)] bg-white">
                <div className="flex min-h-[56px] min-w-0 flex-1 items-center justify-center bg-white px-3 py-2">
                  {loadingCaptcha ? <Loader2 className="size-5 animate-spin text-slate-400" aria-label="Memuat captcha" />
                    : captchaImg ? <img src={captchaImg} alt="Gambar kode captcha" className="block h-auto max-h-20 w-auto max-w-full object-contain sm:max-h-24" />
                    : <span className="text-center text-xs leading-tight text-slate-500">Captcha belum dimuat</span>}
                </div>
                <button type="button" onClick={onRefreshCaptcha} disabled={loadingCaptcha} aria-label="Ganti gambar captcha" title="Ganti gambar captcha" className="grid w-12 shrink-0 place-items-center self-stretch border-l border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#0567c4] disabled:opacity-60"><RefreshCw className="size-5" aria-hidden="true" /></button>
              </div>
              <input ref={captchaRef} id={`${id}-captcha`} type="text" name="jadhuman_webadmin_captcha" value={captchaAnswer} onChange={event => onCaptchaAnswerChange(event.target.value)} placeholder="Ketik kode captcha" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="go" className={`${INPUT} px-3.5`} />
            </div>
          </div>

          <button type="submit" disabled={loadingLogin} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0567c4] px-4 text-[15px] font-bold text-white shadow-[0_12px_22px_-14px_rgba(5,103,196,0.9)] transition hover:bg-[#04579f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--app-primary)] active:scale-[0.99] disabled:opacity-60">
            {loadingLogin ? <Loader2 className="size-4.5 animate-spin" aria-hidden="true" /> : <LogIn className="size-4.5" aria-hidden="true" />}
            {loadingLogin ? 'Memeriksa akun...' : 'Masuk Web Admin'}
          </button>
        </form>
      </div>
    </section>
  );
}
