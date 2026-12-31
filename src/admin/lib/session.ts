import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { readWebNewSessionRaw, saveWebNewSession, subscribeWebNewSession, webnewApi, type WebNewSession } from '../../lib/webnewApi';
import { errorMessage, listRows } from './api';
import type { Row } from '../types';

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
    // Sesi lama belum menyimpan allInstansi: jangan dikunci di layar, server tetap membatasi datanya.
    const allInstansi = session?.allInstansi !== false;
    const isPegawai = session?.isPegawai === true;
    return { allInstansi, kodeInstansi, locked: false, isPegawai, hasEselon: !isPegawai || !!session?.kodeEselon, kodeUnor: String(session?.kodeUnor || ''), idPegawai: isPegawai ? String(session?.idPegawai || '') : '' };
  }, [session]);
}

const menuCache = new Map<string, Promise<Row[]>>();
const menuListeners = new Set<() => void>();
/** Hak akses baru saja diubah: muat ulang izin role yang sedang dipakai. */
export function refreshRoleMenus() {
  menuCache.clear();
  menuListeners.forEach(listener => listener());
}

/** Menu beserta izin role yang sedang masuk; null selama belum diketahui. */
function useRoleMenus(): Row[] | null {
  const session = useWebNewSession();
  const token = session?.token;
  const roleId = session?.roleId;
  const [menus, setMenus] = useState<Row[] | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const refresh = () => setVersion(current => current + 1);
    menuListeners.add(refresh);
    return () => { menuListeners.delete(refresh); };
  }, []);
  useEffect(() => {
    setMenus(null);
    if (!token || !roleId) return;
    let active = true;
    let request = menuCache.get(token);
    if (!request) {
      request = listRows('/menu/by-role', { roleId }).then(result => result.items);
      menuCache.set(token, request);
      request.catch(() => menuCache.delete(token));
    }
    request.then(items => { if (active) setMenus(items); }, () => undefined);
    return () => { active = false; };
  }, [token, roleId, version]);
  return menus;
}

const normalizeLink = (link: unknown) => String(link || '').replace(/\/+$/, '');
function findMenu(menus: Row[], path: string): Row | null {
  for (const menu of menus) {
    if (normalizeLink(menu.link) === normalizeLink(path)) return menu;
    const child = Array.isArray(menu.children) ? findMenu(menu.children.filter(Boolean) as Row[], path) : null;
    if (child) return child;
  }
  return null;
}
const permissionSet = (value: unknown) => new Set((Array.isArray(value) ? value : []).map(item => String(item).toUpperCase()));

export type Access = { can: (permission: string) => boolean; excel: boolean; pdf: boolean };

/**
 * Izin role pada satu menu web admin. Bila menunya tidak dikenal, tombol tetap tampil:
 * server yang memutuskan dan menolak permintaan tanpa izin.
 */
export function useAccess(path: string): Access {
  const menus = useRoleMenus();
  return useMemo(() => {
    const menu = menus && findMenu(menus, path);
    const granted = permissionSet(menu?.permissionList);
    if (!menu || !granted.size) return { can: () => true, excel: true, pdf: true };
    const known = permissionSet(menu.actionList);
    const reports = known.has('REPORT');
    const split = granted.has('REPORT_EXCEL') || granted.has('REPORT_PDF');
    const report = (kind: string) => !reports || (granted.has('REPORT') && (!split || granted.has(kind)));
    return { can: permission => granted.has(permission), excel: report('REPORT_EXCEL'), pdf: report('REPORT_PDF') };
  }, [menus, path]);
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
