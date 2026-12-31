import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { readWebNewSessionRaw, saveWebNewSession, subscribeWebNewSession, webnewApi, type WebNewSession } from '../../lib/webnewApi';
import { errorMessage } from './api';

export function useWebNewSession(): WebNewSession | null {
  const raw = useSyncExternalStore(subscribeWebNewSession, readWebNewSessionRaw);
  return useMemo(() => {
    try {
      const session = raw ? JSON.parse(raw) as WebNewSession : null;
      return session?.token ? session : null;
    } catch {
      return null;
    }
  }, [raw]);
}

export type Scope = { allInstansi: boolean; kodeInstansi: string; locked: boolean; isPegawai: boolean; hasEselon: boolean; kodeUnor: string; idPegawai: string };

/** Lingkup data akun web admin. Pemilihan pegawai/instansi dibiarkan bebas agar admin bisa mengelola semua data. */
export function useScope(): Scope {
  const session = useWebNewSession();
  return useMemo(() => {
    const kodeInstansi = String(session?.kodeInstansi || '');
    const isPegawai = session?.isPegawai === true;
    // Dibuka penuh di UI agar tidak terikat role/lingkup Webadmin; server tetap penjaga otorisasi akhir.
    return { allInstansi: true, kodeInstansi, locked: false, isPegawai, hasEselon: !isPegawai || !!session?.kodeEselon, kodeUnor: String(session?.kodeUnor || ''), idPegawai: isPegawai ? String(session?.idPegawai || '') : '' };
  }, [session]);
}

/** Hak akses baru saja diubah: muat ulang izin role yang sedang dipakai. */
export function refreshRoleMenus() {
  // Akses dibuat permisif di sisi UI; hook ini dipertahankan agar pemanggil tetap valid.
}

export type Access = { can: (permission: string) => boolean; excel: boolean; pdf: boolean };

/**
 * Izin aksi pada menu web admin.
 * Dibuat permisif agar seluruh fitur admin tetap bisa dipakai tanpa dibatasi role Webadmin di sisi UI.
 * Server tetap menjadi penjaga otorisasi akhir.
 */
export function useAccess(_path: string): Access {
  return useMemo(() => ({ can: () => true, excel: true, pdf: true }), []);
}

export function useWebNewLogin(enabled: boolean) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [captcha, setCaptcha] = useState({ id: '', image: '' });
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [loadingCaptcha, setLoadingCaptcha] = useState(false);
  const [loadingLogin, setLoadingLogin] = useState(false);
  const [loginError, setLoginError] = useState('');

  const refreshCaptcha = useCallback(async (keepError = false) => {
    setLoadingCaptcha(true);
    setCaptchaAnswer('');
    if (!keepError) setLoginError('');
    try {
      const response = await webnewApi({ path: '/user/captcha', method: 'GET' });
      const data = response?.data || response;
      const id = String(data?.captchaId || data?.id || '');
      if (!id) throw new Error('Captcha ID tidak ditemukan.');
      const image = await webnewApi({ path: `/user/captcha/image/${id}`, method: 'GET' });
      if (!image?.base64) throw new Error('Gambar captcha gagal dimuat.');
      setCaptcha({ id, image: `data:${image.contentType || 'image/png'};base64,${image.base64}` });
    } catch (error) {
      setCaptcha({ id: '', image: '' });
      if (!keepError) setLoginError(errorMessage(error, 'Gagal memuat captcha.'));
    } finally {
      setLoadingCaptcha(false);
    }
  }, []);

  useEffect(() => { if (enabled) void refreshCaptcha(); }, [enabled, refreshCaptcha]);

  const login = async () => {
    if (!username.trim() || !password) return setLoginError('Username dan password wajib diisi.');
    if (!captcha.id || !captchaAnswer.trim()) return setLoginError('Captcha wajib diisi.');
    setLoadingLogin(true);
    setLoginError('');
    try {
      const body = await webnewApi({
        path: '/user/login',
        method: 'POST',
        payload: { username: username.trim(), password, captchaId: captcha.id, captchaAnswer: captchaAnswer.trim() },
      });
      const rawToken = body?.token ?? body?.data?.token ?? body?.accessToken;
      const token = typeof rawToken === 'string' ? rawToken : rawToken?.accessToken || rawToken?.token;
      if (!token) throw new Error(body?.message || 'Login gagal: token tidak ditemukan.');
      const user = body?.user || body?.data?.user || {};
      const allInstansi = user.role?.allInstansi ?? user.allInstansi;
      setPassword('');
      saveWebNewSession({
        token,
        username: user.username || username.trim(),
        fullname: user.fullname || user.nama || username.trim(),
        roleName: user.role?.name || 'Admin',
        kodeInstansi: user.kodeInstansi || null,
        kodeUnor: user.kodeUnor || null,
        kodeEselon: user.kodeEselon || null,
        idPegawai: user.idPegawai ? String(user.idPegawai) : null,
        isPegawai: user.role?.isPegawai === true,
        ...(user.roleId || user.role?.id ? { roleId: String(user.roleId || user.role.id) } : {}),
        ...(typeof allInstansi === 'boolean' ? { allInstansi } : {}),
      });
    } catch (error) {
      setLoginError(errorMessage(error, 'Username, password, atau captcha salah.'));
      const code = (error as { code?: string })?.code;
      if (code !== 'WEBNEW_NETWORK' && code !== 'WEBNEW_TIMEOUT') void refreshCaptcha(true);
    } finally {
      setLoadingLogin(false);
    }
  };

  return {
    username, password, captchaAnswer, captchaImg: captcha.image, loadingCaptcha, loadingLogin, loginError,
    onUsernameChange: setUsername,
    onPasswordChange: setPassword,
    onCaptchaAnswerChange: setCaptchaAnswer,
    onRefreshCaptcha: () => void refreshCaptcha(),
    onLogin: () => void login(),
    onLogout: () => saveWebNewSession(null),
  };
}
