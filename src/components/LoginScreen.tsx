import React, { useState, useEffect, useReducer, useRef } from 'react';
import {
  Lock, LogIn, AlertCircle,
  Eye, EyeOff, Clock, CheckCircle2,
  Sun, Moon, User, ShieldAlert,
} from 'lucide-react';
import { verifyPinLayered, decryptAppCredential } from '../lib/encryption';
import { db } from '../lib/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { verifyUserPassword, sanitizeString, DEFAULT_ADMIN_PERMISSIONS } from '../lib/userManager';
import type { UserAccountSafe, TabPermissions } from '../lib/userManager';
import { useAppContext } from '../context/AppContext';
import { createAdminUserAccount, clearSessionByRole } from '../lib/sessionManager';
import AppLogo from './ui/AppLogo';

interface LoginScreenProps {
  onLogin: () => void;
  isDarkMode: boolean;
  toggleDarkMode: () => void;
}

// ─── Rate limiting (persisted multi-layer: localStorage + cookie + Firestore) ───
const MAX_ATTEMPTS      = 5;
const BASE_COOLDOWN_MS  = 5 * 60 * 1000;
const MAX_COOLDOWN_MS   = 60 * 60 * 1000;
const MAX_USERNAME_LEN  = 32;
const MAX_PASSWORD_LEN  = 128;
const MIN_AUTH_DELAY_MS = 900; // timing-safe minimum response
const LS_ATTEMPTS       = 'jadhuman_login_attempts';
const LS_COOLDOWN       = 'jadhuman_cooldown_until';
const LS_LOCK_LEVEL     = 'jadhuman_lock_level';
const CK_GUARD          = 'jdh_gd';

type GuardState = { attempts: number; cooldownUntil: number; lockLevel: number };

function fnv1a(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function getDeviceGuardId(): string {
  try {
    const nav = window.navigator as any;
    const parts = [
      nav.userAgent || '',
      nav.language || '',
      String(nav.hardwareConcurrency || ''),
      String(nav.platform || ''),
      String(screen?.width || ''),
      String(screen?.height || ''),
      String(screen?.colorDepth || ''),
      String(new Date().getTimezoneOffset()),
    ].join('|');
    return `g_${fnv1a(parts)}${fnv1a(parts.split('').reverse().join(''))}`;
  } catch {
    return 'g_fallback';
  }
}

function readCookie(name: string): string | null {
  try {
    const m = document.cookie.match(new RegExp('(?:^|; )' + name.replace(/([.$?*|{}()[\]\\/+^])/g, '\\$1') + '=([^;]*)'));
    return m ? decodeURIComponent(m[1]) : null;
  } catch { return null; }
}

function writeCookie(name: string, value: string, maxAgeSec: number) {
  try {
    document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${maxAgeSec}; Path=/; SameSite=Strict`;
  } catch { /* ignore */ }
}

function clearCookie(name: string) {
  try { document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Strict`; } catch { /* ignore */ }
}

function parseGuard(raw: string | null | undefined): GuardState | null {
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw);
    const attempts = Math.max(0, Number(obj.attempts) || 0);
    const cooldownUntil = Math.max(0, Number(obj.cooldownUntil) || 0);
    const lockLevel = Math.max(0, Number(obj.lockLevel) || 0);
    if (!attempts && !cooldownUntil && !lockLevel) return null;
    return { attempts, cooldownUntil, lockLevel };
  } catch { return null; }
}

function readLocalGuard(): GuardState | null {
  try {
    const raw = localStorage.getItem(LS_COOLDOWN) ? JSON.stringify({
      attempts: Number(localStorage.getItem(LS_ATTEMPTS) || '0'),
      cooldownUntil: Number(localStorage.getItem(LS_COOLDOWN) || '0'),
      lockLevel: Number(localStorage.getItem(LS_LOCK_LEVEL) || '0'),
    }) : (localStorage.getItem(LS_ATTEMPTS) ? JSON.stringify({
      attempts: Number(localStorage.getItem(LS_ATTEMPTS) || '0'),
      cooldownUntil: 0,
      lockLevel: Number(localStorage.getItem(LS_LOCK_LEVEL) || '0'),
    }) : null);
    return parseGuard(raw);
  } catch { return null; }
}

function pickStricterGuard(...items: Array<GuardState | null | undefined>): GuardState {
  const best: GuardState = { attempts: 0, cooldownUntil: 0, lockLevel: 0 };
  for (const g of items) {
    if (!g) continue;
    if (g.cooldownUntil > best.cooldownUntil) best.cooldownUntil = g.cooldownUntil;
    if (g.attempts > best.attempts) best.attempts = g.attempts;
    if (g.lockLevel > best.lockLevel) best.lockLevel = g.lockLevel;
  }
  // if cooldown is active but attempts somehow missing, keep attempts at max
  if (best.cooldownUntil > Date.now() && best.attempts < MAX_ATTEMPTS) best.attempts = MAX_ATTEMPTS;
  return best;
}

function persistGuardLocal(guard: GuardState) {
  try {
    localStorage.setItem(LS_ATTEMPTS, String(guard.attempts));
    localStorage.setItem(LS_LOCK_LEVEL, String(guard.lockLevel));
    if (guard.cooldownUntil > 0) localStorage.setItem(LS_COOLDOWN, String(guard.cooldownUntil));
    else localStorage.removeItem(LS_COOLDOWN);
  } catch { /* ignore */ }
  const maxAge = Math.max(300, Math.ceil((Math.max(guard.cooldownUntil, Date.now() + 3600000) - Date.now()) / 1000));
  writeCookie(CK_GUARD, JSON.stringify(guard), Math.min(maxAge, 7 * 24 * 3600));
}

function clearGuardLocal() {
  try {
    localStorage.removeItem(LS_ATTEMPTS);
    localStorage.removeItem(LS_COOLDOWN);
    localStorage.removeItem(LS_LOCK_LEVEL);
  } catch { /* ignore */ }
  clearCookie(CK_GUARD);
}

async function readGuardRemote(deviceId: string): Promise<GuardState | null> {
  try {
    const snap = await getDoc(doc(db, 'settings', `login_guard_${deviceId}`));
    if (!snap.exists()) return null;
    return parseGuard(JSON.stringify(snap.data()));
  } catch { return null; }
}

async function persistGuardRemote(deviceId: string, guard: GuardState): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', `login_guard_${deviceId}`), {
      attempts: guard.attempts,
      cooldownUntil: guard.cooldownUntil,
      lockLevel: guard.lockLevel,
      updatedAt: Date.now(),
      ua: String(navigator?.userAgent || '').slice(0, 160),
    }, { merge: true });
  } catch { /* ignore */ }
}

async function clearGuardRemote(deviceId: string): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', `login_guard_${deviceId}`), {
      attempts: 0,
      cooldownUntil: 0,
      lockLevel: 0,
      updatedAt: Date.now(),
    }, { merge: true });
  } catch { /* ignore */ }
}

function nextCooldownMs(lockLevel: number): number {
  const ms = BASE_COOLDOWN_MS * Math.pow(2, Math.max(0, lockLevel));
  return Math.min(ms, MAX_COOLDOWN_MS);
}

// ─── Auth reducer ────────────────────────────────────────────────
type AuthStatus = 'IDLE' | 'AUTHENTICATING' | 'LOCKED' | 'SUCCESS';

interface AuthState {
  status: AuthStatus;
  username: string;
  pin: string;
  attempts: number;
  cooldownUntil: number | null;
  lockLevel: number;
  errorMessage: string | null;
}

type AuthAction =
  | { type: 'SET_USERNAME'; payload: string }
  | { type: 'SET_PIN'; payload: string }
  | { type: 'START_AUTH' }
  | { type: 'AUTH_SUCCESS' }
  | { type: 'AUTH_FAILED'; payload: { attempts: number; cooldownUntil?: number | null; lockLevel?: number; errorMsg: string } }
  | { type: 'APPLY_GUARD'; payload: { attempts: number; cooldownUntil: number | null; lockLevel: number; errorMsg?: string | null } }
  | { type: 'UPDATE_COOLDOWN'; payload: { cooldownUntil: number | null; attempts?: number; lockLevel?: number } };

function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'SET_USERNAME':
      return { ...state, username: action.payload.substring(0, MAX_USERNAME_LEN) };
    case 'SET_PIN':
      return { ...state, pin: action.payload.substring(0, MAX_PASSWORD_LEN) };
    case 'START_AUTH':
      return { ...state, status: 'AUTHENTICATING', errorMessage: null };
    case 'AUTH_SUCCESS':
      return { ...state, status: 'SUCCESS', pin: '', errorMessage: null, attempts: 0, cooldownUntil: null, lockLevel: 0 };
    case 'AUTH_FAILED':
      return {
        ...state,
        status: action.payload.cooldownUntil && action.payload.cooldownUntil > Date.now() ? 'LOCKED' : 'IDLE',
        attempts: action.payload.attempts,
        cooldownUntil: action.payload.cooldownUntil ?? state.cooldownUntil,
        lockLevel: action.payload.lockLevel ?? state.lockLevel,
        errorMessage: action.payload.errorMsg,
        pin: '',
      };
    case 'APPLY_GUARD': {
      const locked = !!(action.payload.cooldownUntil && action.payload.cooldownUntil > Date.now());
      return {
        ...state,
        status: locked ? 'LOCKED' : (state.status === 'SUCCESS' ? 'SUCCESS' : 'IDLE'),
        attempts: action.payload.attempts,
        cooldownUntil: action.payload.cooldownUntil,
        lockLevel: action.payload.lockLevel,
        errorMessage: action.payload.errorMsg !== undefined ? action.payload.errorMsg : (locked ? 'Sistem terkunci sementara.' : state.errorMessage),
      };
    }
    case 'UPDATE_COOLDOWN': {
      const cooldownUntil = action.payload.cooldownUntil;
      const locked = !!(cooldownUntil && cooldownUntil > Date.now());
      return {
        ...state,
        cooldownUntil,
        attempts: action.payload.attempts ?? state.attempts,
        lockLevel: action.payload.lockLevel ?? state.lockLevel,
        status: locked ? 'LOCKED' : (state.status === 'SUCCESS' ? 'SUCCESS' : 'IDLE'),
        errorMessage: locked ? state.errorMessage : null,
      };
    }
    default:
      return state;
  }
}

// ─── Input sanitizers ────────────────────────────────────────────
function sanitizeUsername(val: string): string {
  return sanitizeString(val, MAX_USERNAME_LEN).toLowerCase().replace(/\s/g, '');
}
function sanitizePassword(val: string): string {
  // eslint-disable-next-line no-control-regex
  return val.replace(/[\x00-\x1F\x7F]/g, '').substring(0, MAX_PASSWORD_LEN);
}

const cleanInputClass =
  'flex-1 min-w-0 h-full bg-transparent text-[14px] text-slate-800 dark:text-slate-100 ' +
  'placeholder-slate-400 dark:placeholder-slate-500 border-0 outline-none ring-0 shadow-none ' +
  'focus:outline-none focus:ring-0 disabled:opacity-50';

// ─── Main Component ──────────────────────────────────────────────
export default function LoginScreen({ onLogin, isDarkMode, toggleDarkMode }: LoginScreenProps) {
  const { setCurrentUser, setTabPermissions } = useAppContext();

  const [state, dispatch] = useReducer(authReducer, {
    status: 'IDLE', username: '', pin: '',
    attempts: 0, cooldownUntil: null, lockLevel: 0, errorMessage: null,
  });

  const [showPin, setShowPin] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const authInFlight = useRef(false);
  const guardIdRef = useRef<string>(getDeviceGuardId());
  const guardReadyRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    const guardId = guardIdRef.current;

    // 1) Synchronous local guard (localStorage + cookie) so refresh/clear-cache-resistance is immediate.
    const localGuard = pickStricterGuard(readLocalGuard(), parseGuard(readCookie(CK_GUARD)));
    if (localGuard.cooldownUntil > Date.now() || localGuard.attempts > 0 || localGuard.lockLevel > 0) {
      // Normalize expired cooldown but keep lockLevel for escalation.
      const normalized: GuardState = {
        attempts: localGuard.cooldownUntil > Date.now() ? Math.max(localGuard.attempts, MAX_ATTEMPTS) : 0,
        cooldownUntil: localGuard.cooldownUntil > Date.now() ? localGuard.cooldownUntil : 0,
        lockLevel: localGuard.lockLevel,
      };
      persistGuardLocal(normalized);
      dispatch({
        type: 'APPLY_GUARD',
        payload: {
          attempts: normalized.attempts,
          cooldownUntil: normalized.cooldownUntil > Date.now() ? normalized.cooldownUntil : null,
          lockLevel: normalized.lockLevel,
          errorMsg: normalized.cooldownUntil > Date.now() ? 'Sistem terkunci sementara. Tunggu hitung mundur selesai.' : null,
        },
      });
    } else {
      clearGuardLocal();
    }

    // 2) Remote guard (Firestore) - survives full browser data clear.
    let cancelled = false;
    guardReadyRef.current = (async () => {
      const remote = await readGuardRemote(guardId);
      if (cancelled) return;
      if (!remote) {
        // No remote record yet: if local says locked, push it to remote.
        const localNow = pickStricterGuard(readLocalGuard(), parseGuard(readCookie(CK_GUARD)));
        if (localNow.cooldownUntil > Date.now() || localNow.lockLevel > 0) {
          void persistGuardRemote(guardId, localNow);
        }
        return;
      }
      const localNow = pickStricterGuard(readLocalGuard(), parseGuard(readCookie(CK_GUARD)));
      const merged = pickStricterGuard(localNow, remote);
      const normalized: GuardState = {
        attempts: merged.cooldownUntil > Date.now() ? Math.max(merged.attempts, MAX_ATTEMPTS) : 0,
        cooldownUntil: merged.cooldownUntil > Date.now() ? merged.cooldownUntil : 0,
        lockLevel: merged.lockLevel,
      };
      persistGuardLocal(normalized);
      // Sync back if remote was weaker (keeps server authoritative/strict)
      if ((remote.cooldownUntil || 0) < normalized.cooldownUntil || (remote.lockLevel || 0) < normalized.lockLevel || (remote.attempts || 0) < normalized.attempts) {
        void persistGuardRemote(guardId, normalized);
      }
      dispatch({
        type: 'APPLY_GUARD',
        payload: {
          attempts: normalized.attempts,
          cooldownUntil: normalized.cooldownUntil > Date.now() ? normalized.cooldownUntil : null,
          lockLevel: normalized.lockLevel,
          errorMsg: normalized.cooldownUntil > Date.now() ? 'Sistem terkunci sementara. Tunggu hitung mundur selesai.' : null,
        },
      });
    })();

    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let iv: ReturnType<typeof setInterval> | undefined;
    if (state.cooldownUntil && state.cooldownUntil > Date.now()) {
      const tick = () => {
        const rem = Math.ceil((state.cooldownUntil! - Date.now()) / 1000);
        if (rem <= 0) {
          setTimeLeft(0);
          // Cooldown finished: clear attempts/cooldown but KEEP lockLevel for escalation.
          const next: GuardState = { attempts: 0, cooldownUntil: 0, lockLevel: state.lockLevel || 0 };
          persistGuardLocal(next);
          void persistGuardRemote(guardIdRef.current, next);
          dispatch({ type: 'UPDATE_COOLDOWN', payload: { cooldownUntil: null, attempts: 0, lockLevel: next.lockLevel } });
        } else {
          setTimeLeft(rem);
        }
      };
      tick();
      iv = setInterval(tick, 1000);
    } else {
      setTimeLeft(0);
    }
    return () => { if (iv) clearInterval(iv); };
  }, [state.cooldownUntil, state.lockLevel]);

  const fmtTime = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  const handleAuthentication = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (authInFlight.current) return;

    // Always re-check persisted guard (prevents bypass by clearing localStorage while page is open).
    // Wait briefly for remote guard hydration so cleared-cache bypass can't slip in before Firestore responds.
    try {
      await Promise.race([guardReadyRef.current, new Promise((r) => setTimeout(r, 2500))]);
    } catch { /* ignore */ }
    const localNow = pickStricterGuard(readLocalGuard(), parseGuard(readCookie(CK_GUARD)));
    const activeLockUntil = Math.max(
      localNow.cooldownUntil || 0,
      (state.cooldownUntil && state.cooldownUntil > Date.now()) ? state.cooldownUntil : 0
    );
    if (activeLockUntil > Date.now()) {
      persistGuardLocal({ attempts: Math.max(localNow.attempts, MAX_ATTEMPTS), cooldownUntil: activeLockUntil, lockLevel: Math.max(localNow.lockLevel, state.lockLevel) });
      dispatch({ type: 'AUTH_FAILED', payload: { attempts: Math.max(state.attempts, MAX_ATTEMPTS), cooldownUntil: activeLockUntil, lockLevel: Math.max(localNow.lockLevel, state.lockLevel), errorMsg: `Akses ditolak. Tunggu ${fmtTime(Math.ceil((activeLockUntil - Date.now()) / 1000))}.` } });
      return;
    }

    const uname = sanitizeUsername(state.username);
    const pass  = sanitizePassword(state.pin);

    if (!uname || !pass) {
      dispatch({ type: 'AUTH_FAILED', payload: { attempts: state.attempts, lockLevel: state.lockLevel, cooldownUntil: null, errorMsg: 'ID pengguna dan kata sandi wajib diisi.' } });
      return;
    }

    authInFlight.current = true;
    dispatch({ type: 'START_AUTH' });
    const t0 = Date.now();

    try {
      let authenticated = false;
      let loginAsUser: UserAccountSafe | null = null;
      let loginPermissions: TabPermissions = DEFAULT_ADMIN_PERMISSIONS;

      const authRef = doc(db, 'settings', 'auth');
      const authSnap = await getDoc(authRef);

      if (authSnap.exists()) {
        const data = authSnap.data();

        const storedAdminUser = typeof data.adminUsername === 'string'
          ? data.adminUsername.toLowerCase().trim()
          : '';

        const usernameOk = storedAdminUser
          ? uname === storedAdminUser
          : !uname;

        if (usernameOk) {
          if (data.pinEncrypted) {
            try {
              const dec = decryptAppCredential(data.pinEncrypted);
              if (dec && dec === pass) authenticated = true;
            } catch { /* ignore */ }
          }
          if (!authenticated && data.pinHash) {
            if (verifyPinLayered(pass, data.pinHash)) authenticated = true;
          }
        }

        if (authenticated) {
          loginAsUser = null;
          loginPermissions = DEFAULT_ADMIN_PERMISSIONS;
        }
      }

      if (!authenticated && uname) {
        const userSafe = await verifyUserPassword(uname, pass);
        if (userSafe) {
          authenticated = true;
          loginAsUser = userSafe;
          loginPermissions = userSafe.permissions;
        }
      }

      const elapsed = Date.now() - t0;
      if (elapsed < MIN_AUTH_DELAY_MS) {
        await new Promise(r => setTimeout(r, MIN_AUTH_DELAY_MS - elapsed));
      }

      if (authenticated) {
        clearGuardLocal();
        void clearGuardRemote(guardIdRef.current);

        if (!loginAsUser) {
          loginAsUser = createAdminUserAccount(uname || 'admin');
        }

        const oppositeRole = loginAsUser.role === 'admin' ? 'user' : 'admin';
        clearSessionByRole(oppositeRole);

        setCurrentUser(loginAsUser);
        setTabPermissions(loginPermissions);
        dispatch({ type: 'AUTH_SUCCESS' });
        setTimeout(() => onLogin(), 900);
      } else {
        throw new Error('invalid_credentials');
      }
    } catch {
      const elapsed = Date.now() - t0;
      if (elapsed < MIN_AUTH_DELAY_MS) {
        await new Promise(r => setTimeout(r, MIN_AUTH_DELAY_MS - elapsed));
      }

      // Merge with persisted guard (in case local storage was cleared mid-session)
      const guardId = guardIdRef.current;
      const persisted = pickStricterGuard(readLocalGuard(), parseGuard(readCookie(CK_GUARD)));
      const baseAttempts = Math.max(state.attempts, persisted.attempts || 0);
      const baseLockLevel = Math.max(state.lockLevel, persisted.lockLevel || 0);
      const nextAttempts = baseAttempts + 1;

      if (nextAttempts >= MAX_ATTEMPTS) {
        const lockUntil = Date.now() + nextCooldownMs(baseLockLevel);
        const nextGuard: GuardState = { attempts: nextAttempts, cooldownUntil: lockUntil, lockLevel: baseLockLevel + 1 };
        persistGuardLocal(nextGuard);
        void persistGuardRemote(guardId, nextGuard);
        dispatch({
          type: 'AUTH_FAILED',
          payload: {
            attempts: nextAttempts,
            cooldownUntil: lockUntil,
            lockLevel: nextGuard.lockLevel,
            errorMsg: `Terlalu banyak percobaan gagal. Sistem dikunci sementara selama ${Math.ceil(nextCooldownMs(baseLockLevel) / 60000)} menit.`,
          },
        });
      } else {
        const nextGuard: GuardState = { attempts: nextAttempts, cooldownUntil: 0, lockLevel: baseLockLevel };
        persistGuardLocal(nextGuard);
        void persistGuardRemote(guardId, nextGuard);
        dispatch({
          type: 'AUTH_FAILED',
          payload: {
            attempts: nextAttempts,
            cooldownUntil: null,
            lockLevel: baseLockLevel,
            errorMsg: `Kredensial salah. ${MAX_ATTEMPTS - nextAttempts} percobaan tersisa.`,
          },
        });
      }
    } finally {
      authInFlight.current = false;
    }
  };

  const isLocked  = state.status === 'LOCKED';
  const isAuthing = state.status === 'AUTHENTICATING';
  const canSubmit =
    !isLocked &&
    !isAuthing &&
    sanitizeUsername(state.username).length > 0 &&
    sanitizePassword(state.pin).length > 0;

  return (
    <div className="login-sky relative h-[100dvh] overflow-hidden flex flex-col font-sans antialiased">
      <div className="login-blue-glow" aria-hidden="true" />
      <div className="login-orbitals" aria-hidden="true">
        <div className="login-orbital-ring login-orbital-ring-1" />
        <div className="login-orbital-ring login-orbital-ring-2" />
        <div className="login-orbital-ring login-orbital-ring-3" />
      </div>

      <div className="login-clouds" aria-hidden="true">
        <div className="login-cloud-layer login-cloud-back">
          <div className="login-cloud-puff" style={{ width: 480, height: 280, left: '2%', bottom: 60 }} />
          <div className="login-cloud-puff" style={{ width: 560, height: 320, left: '22%', bottom: 40 }} />
          <div className="login-cloud-puff" style={{ width: 520, height: 300, left: '52%', bottom: 55 }} />
          <div className="login-cloud-puff" style={{ width: 540, height: 310, right: '2%', bottom: 45 }} />
        </div>
        <div className="login-cloud-layer login-cloud-mid">
          <div className="login-cloud-puff" style={{ width: 440, height: 260, left: '-3%', bottom: 15 }} />
          <div className="login-cloud-puff" style={{ width: 500, height: 290, left: '18%', bottom: -10 }} />
          <div className="login-cloud-puff" style={{ width: 470, height: 270, left: '45%', bottom: 10 }} />
          <div className="login-cloud-puff" style={{ width: 520, height: 300, left: '68%', bottom: -5 }} />
          <div className="login-cloud-puff" style={{ width: 420, height: 250, right: '-4%', bottom: 20 }} />
        </div>
        <div className="login-cloud-layer login-cloud-front">
          <div className="login-cloud-puff" style={{ width: 650, height: 260, left: '-5%', bottom: -40 }} />
          <div className="login-cloud-puff" style={{ width: 720, height: 290, left: '25%', bottom: -50 }} />
          <div className="login-cloud-puff" style={{ width: 700, height: 280, right: '-5%', bottom: -45 }} />
        </div>
      </div>

      <header className="relative z-20 w-full px-5 pt-4 sm:px-10 sm:pt-8 flex items-center justify-between">
        <div className="inline-flex items-center gap-2.5">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[12px] bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shadow-md shadow-slate-900/10 dark:shadow-black/25">
            <AppLogo className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>
          <span className="font-display font-bold text-[18px] sm:text-[19px] tracking-tight text-slate-900 dark:text-slate-100">JADHUMAN</span>
        </div>
        <button
          type="button"
          onClick={toggleDarkMode}
          className="p-2 sm:p-2.5 rounded-xl bg-white/70 dark:bg-slate-800/80 border border-white/80 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 backdrop-blur-sm transition-colors shadow-sm"
          aria-label={isDarkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
        >
          {isDarkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
      </header>

      <main className="relative z-10 flex-1 min-h-0 flex items-center justify-center px-4 py-2 sm:py-4 sm:px-6 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <section className="login-card relative w-full max-w-[420px] px-5 py-5 sm:px-8 sm:py-7" aria-labelledby="login-heading">
          <div className="flex justify-center mb-1.5 sm:mb-2">
            <img
              src="/assets/jdm-animated.svg"
              alt="JADHUMAN"
              className="w-[88px] h-[88px] sm:w-[120px] sm:h-[120px] object-contain select-none pointer-events-none drop-shadow-[0_10px_24px_rgba(15,23,42,0.12)] dark:drop-shadow-[0_12px_28px_rgba(0,0,0,0.32)]"
              draggable={false}
              decoding="async"
              loading="eager"
            />
          </div>

          <div className="text-center mb-4 sm:mb-5">
            <h1 id="login-heading" className="font-display font-bold text-[22px] sm:text-[25px] tracking-tight text-slate-900 dark:text-slate-100 mb-1.5 sm:mb-2">
              Masuk ke JADHUMAN
            </h1>
            <p className="text-[13px] sm:text-[13.5px] leading-relaxed text-slate-500 dark:text-slate-400 max-w-[300px] mx-auto">
              Masuk dengan akun Anda untuk melanjutkan.
            </p>
          </div>

          {state.status === 'SUCCESS' && (
            <div className="absolute inset-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm flex flex-col justify-center items-center rounded-[28px]">
              <div className="w-14 h-14 bg-emerald-50 dark:bg-emerald-500/10 rounded-full flex items-center justify-center mb-4 border border-emerald-200 dark:border-emerald-500/30">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-1">Autentikasi Berhasil</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">Menyiapkan workspace...</p>
            </div>
          )}

          <form onSubmit={handleAuthentication} className="space-y-4 relative">
            {state.errorMessage && (
              <div className={`flex items-start gap-3 p-3.5 rounded-xl text-sm border ${
                isLocked
                  ? 'bg-red-50/90 border-red-200 text-red-700 dark:bg-red-500/10 dark:border-red-500/30 dark:text-red-300'
                  : 'bg-amber-50/90 border-amber-200 text-amber-700 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-300'
              }`}>
                {isLocked ? <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" /> : <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />}
                <span className="leading-relaxed">{state.errorMessage}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="login-username" className="block text-xs font-medium text-slate-600 dark:text-slate-300 px-0.5">
                ID Pengguna
              </label>
              <div className="login-input-wrap flex items-center px-3.5 h-[48px] rounded-[14px] bg-white/75 dark:bg-slate-900/65 border border-slate-200/80 dark:border-slate-700/80 focus-within:border-blue-500 dark:focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-500/20 transition-all overflow-hidden">
                <User className="w-[18px] h-[18px] text-slate-400 dark:text-slate-500 shrink-0 mr-2.5" />
                <input
                  id="login-username"
                  type="text"
                  value={state.username}
                  disabled={isLocked || isAuthing}
                  onChange={e => dispatch({ type: 'SET_USERNAME', payload: e.target.value })}
                  className={cleanInputClass}
                  placeholder="Masukkan ID pengguna"
                  autoComplete="username"
                  spellCheck={false}
                  autoCorrect="off"
                  autoCapitalize="none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between items-center px-0.5">
                <label htmlFor="login-password" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Kata Sandi
                </label>
                {isLocked && (
                  <span className="text-[11px] font-semibold text-red-600 dark:text-red-400 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> {fmtTime(timeLeft)}
                  </span>
                )}
              </div>
              <div className="login-input-wrap flex items-center px-3.5 h-[48px] rounded-[14px] bg-white/75 dark:bg-slate-900/65 border border-slate-200/80 dark:border-slate-700/80 focus-within:border-blue-500 dark:focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-500/20 transition-all overflow-hidden">
                <Lock className="w-[18px] h-[18px] text-slate-400 dark:text-slate-500 shrink-0 mr-2.5" />
                <input
                  id="login-password"
                  type={showPin ? 'text' : 'password'}
                  value={state.pin}
                  disabled={isLocked || isAuthing}
                  onChange={e => dispatch({ type: 'SET_PIN', payload: e.target.value })}
                  className={cleanInputClass}
                  placeholder={isLocked ? 'Terkunci' : 'Masukkan kata sandi'}
                  autoComplete="current-password"
                  spellCheck={false}
                  autoCorrect="off"
                  autoCapitalize="none"
                />
                <button
                  type="button"
                  onClick={() => setShowPin(!showPin)}
                  disabled={isLocked || isAuthing}
                  className="ml-2 p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 rounded-lg transition-colors disabled:opacity-50 shrink-0"
                  aria-label={showPin ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                >
                  {showPin ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
                </button>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={!canSubmit}
                className="login-btn-primary w-full h-[48px] rounded-[13px] text-white font-semibold text-[14.5px] flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {isAuthing ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Memverifikasi...</span>
                  </>
                ) : isLocked ? (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Akses Tertutup</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>Masuk</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}
