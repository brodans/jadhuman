import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, Edit3, Eye, EyeOff, Loader2, Lock, Save, Search, Trash2, User, UserPlus, Users, X } from 'lucide-react';
import Alert from './ui/Alert';
import PermissionEditor from './PermissionEditor';
import { useAppContext } from '../context/AppContext';
import { useBackButton } from '../hooks/useBackButton';
import { ADMIN_TABS } from '../admin/data/menu';
import {
  fetchAllUsers,
  createUserAccount,
  updateUserAccount,
  deleteUserAccount,
  DEFAULT_USER_PERMISSIONS,
  type UserAccountSafe,
  type TabPermissions,
} from '../lib/userManager';

type UserFormMode = 'idle' | 'create' | 'edit';
interface Props { onClose: () => void; }

const userInputClass = 'h-11 w-full min-w-0 rounded-xl border border-[var(--app-border)] bg-[var(--app-card)] px-3.5 text-base text-[var(--app-fg)] outline-none transition-[border-color,box-shadow] placeholder:text-slate-400 focus:border-[var(--app-primary)] focus:ring-4 focus:ring-[var(--app-primary)]/15 sm:text-sm';

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error) return err.message;
  return fallback;
}

const labelClass = 'mb-1.5 block text-[13px] font-semibold text-[var(--app-fg)]';
const iconButton = 'grid size-11 shrink-0 place-items-center rounded-xl text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)]';
const primaryButton = 'inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0567c4] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#04579f] disabled:opacity-60';

const ADMIN_KEYS = new Set<string>(ADMIN_TABS);
function countAllowed(permissions: TabPermissions): string {
  const active = Object.entries(permissions).filter(([key, allowed]) => allowed && key.startsWith('tab')).map(([key]) => key);
  const admin = active.filter(key => ADMIN_KEYS.has(key)).length;
  return `${active.length - admin} menu umum, ${admin} menu Fitur Admin`;
}

function UserManagement({ onClose }: Props) {
  const [keyword, setKeyword] = useState('');
  const [users, setUsers] = useState<UserAccountSafe[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [mode, setMode] = useState<UserFormMode>('idle');
  const [editingId, setEditingId] = useState<string | null>(null);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [form, setForm] = useState({
    username: '',
    password: '',
    confirmPassword: '',
    permissions: { ...DEFAULT_USER_PERMISSIONS } as TabPermissions,
  });
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const loadUsers = async () => {
    setLoading(true);
    setError('');
    try {
      const list = await fetchAllUsers();
      setUsers(list.sort((a, b) => a.username.localeCompare(b.username)));
    } catch (err) {
      setError(getErrorMessage(err, 'Gagal memuat pengguna.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const resetForm = () => {
    setMode('idle');
    setEditingId(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
    setForm({
      username: '',
      password: '',
      confirmPassword: '',
      permissions: { ...DEFAULT_USER_PERMISSIONS },
    });
  };

  const saveUser = async () => {
    if (!form.username.trim()) return setError('Username wajib diisi.');
    if (!/^[a-z0-9_.-]+$/i.test(form.username))
      return setError('Username hanya boleh huruf, angka, _ . -');
    if (mode === 'create' && !form.password)
      return setError('Password wajib diisi.');
    if (form.password && form.password.length < 4)
      return setError('Password minimal 4 karakter.');
    if (
      (mode === 'create' || form.password) &&
      form.password !== form.confirmPassword
    )
      return setError('Konfirmasi password tidak cocok.');

    setSaving(true);
    setError('');
    setMessage('');
    try {
      if (mode === 'create') {
        await createUserAccount(
          form.username.trim().toLowerCase(),
          form.password,
          form.permissions
        );
        setMessage('Pengguna baru berhasil dibuat.');
      } else if (editingId) {
        await updateUserAccount(editingId, {
          username: form.username.trim().toLowerCase(),
          password: form.password || undefined,
          permissions: form.permissions,
        });
        setMessage('Data pengguna berhasil diperbarui.');
      }
      resetForm();
      await loadUsers();
    } catch (err) {
      setError(getErrorMessage(err, 'Gagal menyimpan pengguna.'));
    } finally {
      setSaving(false);
    }
  };

  const beginEdit = (user: UserAccountSafe) => {
    setMode('edit');
    setEditingId(user.id);
    setForm({
      username: user.username,
      password: '',
      confirmPassword: '',
      permissions: { ...user.permissions },
    });
    setError('');
    setMessage('');
  };

  const removeUser = async (id: string) => {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await deleteUserAccount(id);
      setConfirmDelete(null);
      setMessage('Pengguna berhasil dihapus.');
      await loadUsers();
    } catch (err) {
      setError(getErrorMessage(err, 'Gagal menghapus pengguna.'));
    } finally {
      setSaving(false);
    }
  };

  const editing = mode !== 'idle';
  // Tombol Back dari formulir kembali ke daftar, bukan menutup jendela.
  useBackButton(() => { resetForm(); return true; }, editing);
  const shown = users.filter(user => user.username.includes(keyword.trim().toLowerCase()));
  const passwordField = (key: 'password' | 'confirmPassword', label: string, placeholder: string, visible: boolean, setVisible: (value: boolean) => void) => (
    <div>
      <label htmlFor={`akun-${key}`} className={labelClass}>{label}</label>
      <div className="relative">
        <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input id={`akun-${key}`} type={visible ? 'text' : 'password'} autoComplete="new-password" value={form[key]} placeholder={placeholder}
          onChange={event => setForm(prev => ({ ...prev, [key]: event.target.value }))} className={`${userInputClass} pl-10 pr-12`} />
        <button type="button" aria-label={visible ? 'Sembunyikan password' : 'Tampilkan password'} onClick={() => setVisible(!visible)} className="absolute inset-y-0 right-0.5 grid w-11 place-items-center text-slate-500 hover:text-[var(--app-primary)] dark:text-slate-400">
          {visible ? <EyeOff className="size-4.5" aria-hidden="true" /> : <Eye className="size-4.5" aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
  const alerts = (error || message) && (
    <div className="shrink-0 px-4 pt-4 sm:px-6">{error ? <Alert tone="error">{error}</Alert> : <Alert tone="success">{message}</Alert>}</div>
  );

  if (editing) {
    return (
      <form className="flex min-h-0 flex-1 flex-col" onSubmit={event => { event.preventDefault(); if (!saving) void saveUser(); }}>
        <header className="flex shrink-0 items-center gap-2 border-b border-[var(--app-border)] px-2.5 py-2.5 sm:px-4">
          <button type="button" onClick={resetForm} aria-label="Kembali ke daftar pengguna" className={iconButton}><ArrowLeft className="size-5" aria-hidden="true" /></button>
          <h2 className="min-w-0 truncate text-base font-bold text-[var(--app-fg)] sm:text-lg">{mode === 'create' ? 'Tambah Pengguna' : `Ubah @${form.username}`}</h2>
        </header>
        {alerts}
        <div className="custom-scrollbar min-h-0 flex-1 space-y-6 overflow-y-auto p-4 sm:p-6">
          <div className="grid gap-4">
            <div>
              <label htmlFor="akun-username" className={labelClass}>Username</label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input id="akun-username" value={form.username} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="Huruf kecil, angka, _ . -"
                  onChange={event => setForm(prev => ({ ...prev, username: event.target.value.toLowerCase().replace(/\s/g, '') }))} className={`${userInputClass} pl-10`} />
              </div>
            </div>
            {passwordField('password', mode === 'edit' ? 'Password baru (opsional)' : 'Password', mode === 'edit' ? 'Kosongkan bila tidak diubah' : 'Minimal 4 karakter', showPassword, setShowPassword)}
            {(mode === 'create' || form.password) && passwordField('confirmPassword', 'Ulangi password', 'Ketik password yang sama', showConfirmPassword, setShowConfirmPassword)}
          </div>
          <PermissionEditor value={form.permissions} onChange={permissions => setForm(prev => ({ ...prev, permissions }))} />
        </div>
        <footer className="flex shrink-0 gap-2.5 border-t border-[var(--app-border)] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:justify-end sm:px-6">
          <button type="button" onClick={resetForm} className="h-11 rounded-xl border border-[var(--app-border)] px-5 text-sm font-semibold text-[var(--app-fg)] transition-colors hover:bg-[var(--app-accent)] max-sm:flex-1">Batal</button>
          <button type="submit" disabled={saving} className={`${primaryButton} max-sm:flex-[2]`}>{saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />}{saving ? 'Menyimpan...' : 'Simpan'}</button>
        </footer>
      </form>
    );
  }

  return (
    <>
      <header className="flex shrink-0 items-center gap-3 border-b border-[var(--app-border)] py-2.5 pl-4 pr-2.5 sm:pl-6 sm:pr-4">
        <Users className="size-5 shrink-0 text-[var(--app-primary)]" aria-hidden="true" />
        <h2 className="min-w-0 flex-1 truncate text-base font-bold text-[var(--app-fg)] sm:text-lg">Manajemen Pengguna</h2>
        <button type="button" onClick={onClose} aria-label="Tutup" className={iconButton}><X className="size-5" aria-hidden="true" /></button>
      </header>
      {alerts}
      <div className="flex shrink-0 gap-2.5 p-4 sm:px-6">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-500 dark:text-slate-400" aria-hidden="true" />
          <input type="search" value={keyword} onChange={event => setKeyword(event.target.value)} aria-label="Cari pengguna" placeholder="Cari username" className={`${userInputClass} pl-10`} />
        </div>
        <button type="button" onClick={() => { setMode('create'); setError(''); setMessage(''); }} className={primaryButton}><UserPlus className="size-4" aria-hidden="true" />Tambah<span className="max-sm:hidden"> Pengguna</span></button>
      </div>
      <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pb-4 sm:px-6 sm:pb-6">
        {loading ? <p role="status" className="flex items-center justify-center gap-2 py-12 text-sm text-[var(--app-muted-fg)]"><Loader2 className="size-4 animate-spin" aria-hidden="true" />Memuat pengguna...</p>
          : !shown.length ? <p className="py-12 text-center text-sm text-[var(--app-muted-fg)]">{users.length ? 'Tidak ada username yang cocok.' : 'Belum ada pengguna. Tekan Tambah untuk membuat akun pertama.'}</p>
          : (
            <ul className="divide-y divide-[var(--app-border)] overflow-hidden rounded-xl border border-[var(--app-border)]">
              {shown.map(user => (
                <li key={user.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 sm:px-4">
                  <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--app-accent)] text-sm font-bold uppercase text-[var(--app-primary)]">{user.username.charAt(0)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[var(--app-fg)]">@{user.username}</p>
                    <p className="text-xs text-[var(--app-muted-fg)]">{countAllowed(user.permissions)}</p>
                  </div>
                  {confirmDelete === user.id ? (
                    <div className="flex items-center gap-2 max-sm:w-full">
                      <span className="flex-1 text-[13px] font-medium text-[var(--app-fg)]">Hapus akun ini?</span>
                      <button type="button" onClick={() => setConfirmDelete(null)} className="h-10 rounded-lg px-3 text-[13px] font-semibold text-[var(--app-fg)] hover:bg-[var(--app-accent)]">Batal</button>
                      <button type="button" disabled={saving} onClick={() => void removeUser(user.id)} className="h-10 rounded-lg bg-rose-600 px-3 text-[13px] font-semibold text-white hover:bg-rose-700 disabled:opacity-60">{saving ? 'Menghapus...' : 'Ya, hapus'}</button>
                    </div>
                  ) : (
                    <div className="flex items-center">
                      <button type="button" onClick={() => beginEdit(user)} aria-label={`Ubah ${user.username}`} title="Ubah" className={iconButton}><Edit3 className="size-4.5" aria-hidden="true" /></button>
                      <button type="button" onClick={() => setConfirmDelete(user.id)} aria-label={`Hapus ${user.username}`} title="Hapus" className={`${iconButton} hover:!bg-rose-50 hover:!text-rose-600 dark:hover:!bg-rose-500/10`}><Trash2 className="size-4.5" aria-hidden="true" /></button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
      </div>
    </>
  );
}

export default function UserManagementModal({ onClose }: Props) {
  const { userRole } = useAppContext();
  useBackButton(() => { onClose(); return true; }, true);
  if (userRole !== 'admin') return null;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
      className="modal-layer fixed inset-0 bg-slate-950/60 z-[200] flex items-end justify-center sm:items-center sm:p-4">
      <motion.div initial={{ opacity: 0, scale: 0.9, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.85, y: 30 }} transition={{ duration: 0.18, ease: 'easeOut' }}
        role="dialog" aria-modal="true" aria-label="Manajemen Pengguna"
        className="flex h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[var(--app-border)] bg-[var(--app-card)] shadow-2xl shadow-slate-950/20 sm:h-[min(760px,calc(100dvh-2rem))] sm:rounded-2xl">
        <UserManagement onClose={onClose} />
      </motion.div>
    </motion.div>
  );
}
