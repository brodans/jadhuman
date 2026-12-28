import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { X, Users, AlertCircle, CheckCircle2, Loader2, Trash2, Edit3, UserPlus, Save, Eye, EyeOff } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { useBackButton } from '../hooks/useBackButton';
import {
  fetchAllUsers,
  createUserAccount,
  updateUserAccount,
  deleteUserAccount,
  DEFAULT_USER_PERMISSIONS,
  PERMISSION_GROUPS,
  TAB_PERMISSION_LABELS,
  SEARCH_PERMISSION_BY_TAB,
  type UserAccountSafe,
  type TabPermissions,
} from '../lib/userManager';

type UserFormMode = 'idle' | 'create' | 'edit';
interface Props { onClose: () => void; }

const userInputClass =
  'w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700/80 rounded-xl bg-white dark:bg-slate-900/60 text-slate-900 dark:text-white placeholder-slate-400 focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 outline-none text-sm transition-all';

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error) return err.message;
  return fallback;
}

function UserManagement() {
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
          '',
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

  const setAllPermissions = (value: boolean) => {
    setForm((prev) => {
      const nextPermissions = {
        ...prev.permissions,
      } as TabPermissions;

      (Object.keys(nextPermissions) as Array<keyof TabPermissions>).forEach((key) => {
        if (key !== 'tabLogin') {
          nextPermissions[key] = value;
        }
      });

      return {
        ...prev,
        permissions: nextPermissions,
      };
    });
  };

  const resetPermissionsToDefault = () => {
    setForm((prev) => ({
      ...prev,
      permissions: { ...DEFAULT_USER_PERMISSIONS },
    }));
  };

  return (
    <div className="space-y-4">
      {/* Header Controls */}
      <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-200 dark:border-slate-700">
        <span className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
          <Users className="w-4 h-4 text-blue-500" /> Manajemen Pengguna
        </span>
        {mode === 'idle' && (
          <button
            type="button"
            onClick={() => {
              setMode('create');
              setError('');
              setMessage('');
            }}
            className="flex items-center gap-1.5 text-xs font-bold bg-blue-600 hover:bg-blue-700 active:scale-95 text-white px-3 py-1.5 rounded-xl shadow-sm transition-all"
          >
            <UserPlus className="w-3.5 h-3.5" /> Tambah Akun
          </button>
        )}
      </div>

      {/* Alert Banners */}
      {error && (
        <div className="p-3 rounded-xl text-xs font-semibold bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800/40 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {message && (
        <div className="p-3 rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {/* Form Tambah/Edit Pengguna */}
      {mode !== 'idle' && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 space-y-3.5 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700/80 rounded-2xl shadow-sm"
        >
          <div className="flex justify-between items-center">
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              {mode === 'create' ? 'Tambah Pengguna Baru' : 'Edit Pengguna'}
            </h3>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
              Username
            </label>
            <input
              value={form.username}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  username: e.target.value.toLowerCase().replace(/\s/g, ''),
                }))
              }
              placeholder="username"
              className={userInputClass}
            />
          </div>

          {/* Password Input with Toggle */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
              {mode === 'edit' ? 'Password Baru (Opsional)' : 'Password'}
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, password: e.target.value }))
                }
                placeholder={
                  mode === 'edit'
                    ? 'Biarkan kosong jika tak diubah'
                    : 'Password'
                }
                className={userInputClass}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Confirm Password Input */}
          {(mode === 'create' || form.password) && (
            <div>
              <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                Konfirmasi Password
              </label>
              <div className="relative">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={form.confirmPassword}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      confirmPassword: e.target.value,
                    }))
                  }
                  placeholder="Ulangi password"
                  className={userInputClass}
                />
                <button
                  type="button"
                  onClick={() =>
                    setShowConfirmPassword(!showConfirmPassword)
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Permission Settings */}
          <div className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                Hak Akses Menu:
              </p>
              <button
                type="button"
                onClick={resetPermissionsToDefault}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                Default
              </button>
              <button
                type="button"
                onClick={() => setAllPermissions(true)}
                className="px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors"
              >
                Semua ON
              </button>
              <button
                type="button"
                onClick={() => setAllPermissions(false)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                Semua OFF
              </button>
            </div>
            {PERMISSION_GROUPS.map((group) => (
              <div key={group.label} className="space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                  {group.label}
                </p>
                <div className="grid grid-cols-1 gap-1.5">
                  {group.keys.map((key) => {
                    const isMandatory = key === 'tabLogin';
                    const isEnabled = form.permissions[key];
                    const searchKey = SEARCH_PERMISSION_BY_TAB[key];
                    const searchEnabled = searchKey ? !!form.permissions[searchKey] : false;

                    return (
                      <div
                        key={key}
                        className={`w-full flex justify-between items-center gap-3 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all text-left ${
                          isMandatory
                            ? 'bg-blue-50/70 border-blue-200 dark:bg-blue-950/30 dark:border-blue-900/60 text-blue-700 dark:text-blue-300'
                            : isEnabled
                            ? 'bg-emerald-50/80 border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-400'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            !isMandatory &&
                            setForm((prev) => {
                              const nextEnabled = !prev.permissions[key];
                              const nextPerms = { ...prev.permissions, [key]: nextEnabled };
                              // Jika menu dimatikan, otomatis matikan izin cari terkait
                              if (!nextEnabled && searchKey) nextPerms[searchKey] = false;
                              // Khusus allowSearchPegawai dipakai bersama tabAbsen & tabInputAktivitas:
                              // jangan matikan search kalau pasangan menu masih aktif
                              if (!nextEnabled && searchKey === 'allowSearchPegawai') {
                                const otherTab = key === 'tabAbsen' ? 'tabInputAktivitas' : key === 'tabInputAktivitas' ? 'tabAbsen' : null;
                                if (otherTab && nextPerms[otherTab]) {
                                  nextPerms[searchKey] = prev.permissions[searchKey];
                                }
                              }
                              return { ...prev, permissions: nextPerms };
                            })
                          }
                          className={`flex-1 min-w-0 text-left ${isMandatory ? 'cursor-default' : 'cursor-pointer'}`}
                        >
                          <span className="block min-w-0 break-words leading-snug">{TAB_PERMISSION_LABELS[key]}</span>
                        </button>

                        <div className="shrink-0 flex items-center gap-2">
                          {searchKey && (
                            <label className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[10px] font-bold select-none ${
                              !isEnabled
                                ? 'opacity-50 cursor-not-allowed border-slate-200 dark:border-slate-700 text-slate-400'
                                : searchEnabled
                                  ? 'bg-sky-100/80 border-sky-200 text-sky-700 dark:bg-sky-900/30 dark:border-sky-800 dark:text-sky-300 cursor-pointer'
                                  : 'bg-white/70 border-slate-200 text-slate-500 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400 cursor-pointer'
                            }`}>
                              <input
                                type="checkbox"
                                checked={searchEnabled}
                                disabled={!isEnabled}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setForm((prev) => ({
                                    ...prev,
                                    permissions: { ...prev.permissions, [searchKey]: checked },
                                  }));
                                }}
                                className="w-3.5 h-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500/30"
                              />
                              Cari
                            </label>
                          )}
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${isMandatory ? 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300' : 'bg-black/5 dark:bg-white/10'}`}>
                            {isMandatory ? 'WAJIB' : isEnabled ? 'ON' : 'OFF'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Form Action Buttons */}
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={saveUser}
              disabled={saving}
              className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors flex justify-center items-center gap-1.5 shadow-sm"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />)}
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2.5 bg-slate-200 dark:bg-slate-700/80 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-colors"
            >
              Batal
            </button>
          </div>
        </motion.div>
      )}

      {/* User List */}
      {loading ? (
        <div className="py-8 text-center text-xs font-semibold text-slate-400 flex justify-center items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
          Memuat data pengguna...
        </div>
      ) : users.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
          Belum ada pengguna terdaftar.
        </div>
      ) : (
        <div className="space-y-2">
          {users.map((user) => (
            <div
              key={user.id}
              className="flex items-center justify-between gap-3 p-3 bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-xl shadow-sm transition-all"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400">
                  <Users className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                  @{user.username}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => beginEdit(user)}
                  className="p-1.5 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg transition-colors text-xs font-bold flex items-center gap-1"
                  title="Edit Pengguna"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Edit</span>
                </button>

                {confirmDelete === user.id ? (
                  <div className="flex items-center gap-1 bg-red-50 dark:bg-red-950/40 p-1 rounded-lg border border-red-200 dark:border-red-900/40">
                    <button
                      type="button"
                      onClick={() => removeUser(user.id)}
                      disabled={saving}
                      className="px-2 py-0.5 text-[11px] font-bold bg-red-600 hover:bg-red-700 text-white rounded transition-colors"
                    >
                      Hapus
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(null)}
                      className="px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded transition-colors"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(user.id)}
                    className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors text-xs font-bold"
                    title="Hapus Pengguna"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function UserManagementModal({ onClose }: Props) {
  const { userRole } = useAppContext();
  useBackButton(() => { onClose(); return true; }, true);
  if (userRole !== 'admin') return null;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
      className="modal-layer fixed inset-0 bg-slate-950/60 z-[200] flex items-center justify-center p-4">
      <motion.div initial={{ opacity: 0, scale: 0.9, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.85, y: 30 }} transition={{ duration: 0.18, ease: 'easeOut' }}
        style={{ width: 'min(100%, calc(100vw - var(--dev-panel-right-offset, 0px) - 2rem))', maxWidth: '32rem' }}
        className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl shadow-slate-950/20 h-auto min-h-0 sm:min-h-[min(560px,calc(100dvh-2rem))] max-h-[calc(100dvh-2rem)] border border-slate-200 dark:border-slate-700/80 overflow-hidden flex flex-col will-change-transform">
        <div className="flex justify-between items-center p-4 sm:p-5 border-b border-slate-200 dark:border-slate-700/80 shrink-0 bg-white/80 dark:bg-slate-800/80 backdrop-blur">
          <h2 className="text-base sm:text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-500" /> Manajemen Pengguna
          </h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto flex-1 custom-scrollbar p-4 sm:p-5">
          <UserManagement />
        </div>
        <div className="shrink-0 border-t border-slate-100 bg-white/95 p-3 dark:border-slate-700/80 dark:bg-slate-800/95 sm:p-4">
          <button type="button" onClick={onClose} className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-700">Tutup</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
