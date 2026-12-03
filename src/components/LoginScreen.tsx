import React, { useState, useEffect, useReducer, useRef } from 'react';
import {
  Lock, LogIn, AlertCircle,
  Eye, EyeOff, Clock, CheckCircle2,
  Sun, Moon, User, ShieldAlert,
} from 'lucide-react';
import { verifyPinLayered, decryptAppCredential } from '../lib/encryption';
import { db } from '../lib/firebase';
import { doc, getDoc } from 'firebase/firestore';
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

// ─── Rate limiting ───────────────────────────────────────────────
const MAX_ATTEMPTS      = 5;
const COOLDOWN_MS       = 5 * 60 * 1000;
const MAX_USERNAME_LEN  = 32;
const MAX_PASSWORD_LEN  = 128;
const MIN_AUTH_DELAY_MS = 800; // timing-safe minimum response
const LS_ATTEMPTS       = 'jadhuman_login_attempts';
const LS_COOLDOWN       = 'jadhuman_cooldown_until';

// ─── Auth reducer ────────────────────────────────────────────────
type AuthStatus = 'IDLE' | 'AUTHENTICATING' | 'LOCKED' | 'SUCCESS';

interface AuthState {
  status: AuthStatus;
  username: string;
  pin: string;
  attempts: number;
  cooldownUntil: number | null;
  errorMessage: string | null;
}

type AuthAction =
  | { type: 'SET_USERNAME'; payload: string }
  | { type: 'SET_PIN'; payload: string }
  | { type: 'START_AUTH' }
  | { type: 'AUTH_SUCCESS' }
  | { type: 'AUTH_FAILED'; payload: { attempts: number; cooldownUntil?: number; errorMsg: string } }
  | { type: 'UPDATE_COOLDOWN'; payload: number | null };

function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'SET_USERNAME':
      return { ...state, username: action.payload.substring(0, MAX_USERNAME_LEN) };
    case 'SET_PIN':
      return { ...state, pin: action.payload.substring(0, MAX_PASSWORD_LEN) };
    case 'START_AUTH':
      return { ...state, status: 'AUTHENTICATING', errorMessage: null };
    case 'AUTH_SUCCESS':
      return { ...state, status: 'SUCCESS', pin: '', errorMessage: null };
    case 'AUTH_FAILED':
      return {
        ...state,
        status: action.payload.cooldownUntil ? 'LOCKED' : 'IDLE',
        attempts: action.payload.attempts,
        cooldownUntil: action.payload.cooldownUntil ?? state.cooldownUntil,
        errorMessage: action.payload.errorMsg,
        pin: '',
      };
    case 'UPDATE_COOLDOWN':
      return {
        ...state,
        cooldownUntil: action.payload,
        status: action.payload && action.payload > Date.now() ? 'LOCKED' : 'IDLE',
      };
    default:
      return state;
  }
}

// ─── Input sanitizers ────────────────────────────────────────────
function sanitizeUsername(val: string): string {
  return sanitizeString(val, MAX_USERNAME_LEN).toLowerCase().replace(/\s/g, '');
}
function sanitizePassword(val: string): string {
  return val.replace(/[\x00-\x1F\x7F]/g, '').substring(0, MAX_PASSWORD_LEN);
}

// ─── Main Component ──────────────────────────────────────────────
export default function LoginScreen({ onLogin, isDarkMode, toggleDarkMode }: LoginScreenProps) {
  const { setCurrentUser, setTabPermissions } = useAppContext();

  const [state, dispatch] = useReducer(authReducer, {
    status: 'IDLE', username: '', pin: '',
    attempts: 0, cooldownUntil: null, errorMessage: null,
  });

  const [showPin, setShowPin] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const authInFlight = useRef(false);

  useEffect(() => {
    const savedAttempts = parseInt(localStorage.getItem(LS_ATTEMPTS) || '0', 10);
    const savedCooldown = parseInt(localStorage.getItem(LS_COOLDOWN) || '0', 10);
    if (savedCooldown && savedCooldown > Date.now()) {
      dispatch({ type: 'AUTH_FAILED', payload: { attempts: savedAttempts, cooldownUntil: savedCooldown, errorMsg: 'Sistem terkunci sementara.' } });
    } else if (savedAttempts > 0) {
      localStorage.setItem(LS_ATTEMPTS, '0');
      localStorage.removeItem(LS_COOLDOWN);
    }
  }, []);

  useEffect(() => {
    let iv: NodeJS.Timeout;
    if (state.cooldownUntil && state.cooldownUntil > Date.now()) {
      iv = setInterval(() => {
        const rem = Math.ceil((state.cooldownUntil! - Date.now()) / 1000);
        if (rem <= 0) {
          setTimeLeft(0);
          dispatch({ type: 'UPDATE_COOLDOWN', payload: null });
          localStorage.removeItem(LS_COOLDOWN);
          localStorage.setItem(LS_ATTEMPTS, '0');
        } else setTimeLeft(rem);
      }, 1000);
    }
    return () => clearInterval(iv);
  }, [state.cooldownUntil]);

  const fmtTime = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  const handleAuthentication = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (authInFlight.current) return;
    if (state.status === 'LOCKED' || state.cooldownUntil) {
      dispatch({ type: 'AUTH_FAILED', payload: { attempts: state.attempts, errorMsg: `Akses ditolak. Tunggu ${fmtTime(timeLeft)}.` } });
      return;
    }

    const uname = sanitizeUsername(state.username);
    const pass  = sanitizePassword(state.pin);

    if (!uname || !pass) {
      dispatch({ type: 'AUTH_FAILED', payload: { attempts: state.attempts, errorMsg: 'ID pengguna dan kata sandi wajib diisi.' } });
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
        localStorage.setItem(LS_ATTEMPTS, '0');
        localStorage.removeItem(LS_COOLDOWN);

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
      const nextAttempts = state.attempts + 1;
      localStorage.setItem(LS_ATTEMPTS, String(nextAttempts));
      if (nextAttempts >= MAX_ATTEMPTS) {
        const lockUntil = Date.now() + COOLDOWN_MS;
        localStorage.setItem(LS_COOLDOWN, String(lockUntil));
        dispatch({ type: 'AUTH_FAILED', payload: { attempts: nextAttempts, cooldownUntil: lockUntil, errorMsg: 'Terlalu banyak percobaan gagal. Sistem dikunci.' } });
      } else {
        dispatch({ type: 'AUTH_FAILED', payload: { attempts: nextAttempts, errorMsg: `Kredensial salah. ${MAX_ATTEMPTS - nextAttempts} percobaan tersisa.` } });
      }
    } finally {
      authInFlight.current = false;
    }
  };

  const isLocked  = state.status === 'LOCKED';
  const isAuthing = state.status === 'AUTHENTICATING';
  const canSubmit = !isLocked && !isAuthing && sanitizeUsername(state.username).length > 0 && sanitizePassword(state.pin).length > 0;

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4 sm:p-6 font-sans bg-slate-100 dark:bg-[#0B1120] overflow-hidden">
      {/* Grid background */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        <div className="login-grid-mask absolute inset-0 bg-[linear-gradient(to_right,#94a3b824_1px,transparent_1px),linear-gradient(to_bottom,#94a3b824_1px,transparent_1px)] bg-[size:28px_28px] dark:bg-[linear-gradient(to_right,#94a3b814_1px,transparent_1px),linear-gradient(to_bottom,#94a3b814_1px,transparent_1px)]" />
      </div>

      {/* Theme Toggle */}
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-20">
        <button
          onClick={toggleDarkMode}
          className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 shadow-sm transition-colors"
          aria-label={isDarkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
        >
          {isDarkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
      </div>

      <div className="relative z-10 w-full max-w-[420px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-600 rounded-2xl shadow-lg shadow-slate-200/60 dark:shadow-black/30">
        <div className="px-6 sm:px-8 pt-8 pb-6 text-center border-b border-slate-200 dark:border-slate-700">
          <div className="inline-flex items-center justify-center w-16 h-16 mb-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100">
            <AppLogo className="w-10 h-10" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">JADHUMAN</h1>
          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-1.5 tracking-[0.2em] uppercase">Ayo Jadhum Rek</p>
        </div>

        <div className="px-6 sm:px-8 py-7 relative">
          {state.status === 'SUCCESS' && (
            <div className="absolute inset-0 z-30 bg-white dark:bg-slate-900 flex flex-col justify-center items-center rounded-b-2xl">
              <div className="w-14 h-14 bg-emerald-50 dark:bg-emerald-500/10 rounded-full flex items-center justify-center mb-4 border border-emerald-200 dark:border-emerald-500/30">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-1">Autentikasi Berhasil</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">Menyiapkan workspace...</p>
            </div>
          )}

          <form onSubmit={handleAuthentication} className="space-y-5" autoComplete="off">
            {state.errorMessage && (
              <div className={`flex items-start gap-3 p-3.5 rounded-xl text-sm border ${
                isLocked
                  ? 'bg-red-50 border-red-200 text-red-700 dark:bg-red-500/10 dark:border-red-500/30 dark:text-red-300'
                  : 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-300'
              }`}>
                {isLocked ? <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" /> : <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />}
                <span className="leading-relaxed">{state.errorMessage}</span>
              </div>
            )}

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="login-username" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                  ID Pengguna
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                    <User className="h-[18px] w-[18px]" />
                  </div>
                  <input
                    id="login-username"
                    type="text"
                    value={state.username}
                    disabled={isLocked || isAuthing}
                    onChange={e => dispatch({ type: 'SET_USERNAME', payload: e.target.value })}
                    className="block w-full pl-10 pr-4 py-3 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors disabled:opacity-50 disabled:bg-slate-100 dark:disabled:bg-slate-800/60"
                    placeholder="Masukkan ID pengguna"
                    autoComplete="username"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <label htmlFor="login-password" className="text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                    Kata Sandi
                  </label>
                  {isLocked && (
                    <span className="text-[11px] font-semibold text-red-600 dark:text-red-400 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> {fmtTime(timeLeft)}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                    <Lock className="h-[18px] w-[18px]" />
                  </div>
                  <input
                    id="login-password"
                    type={showPin ? 'text' : 'password'}
                    value={state.pin}
                    disabled={isLocked || isAuthing}
                    onChange={e => dispatch({ type: 'SET_PIN', payload: e.target.value })}
                    className="block w-full pl-10 pr-11 py-3 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors disabled:opacity-50 disabled:bg-slate-100 dark:disabled:bg-slate-800/60"
                    placeholder={isLocked ? 'Terkunci' : 'Masukkan kata sandi'}
                    autoComplete="current-password"
                  />
                  <div className="absolute inset-y-0 right-1.5 flex items-center">
                    <button
                      type="button"
                      onClick={() => setShowPin(!showPin)}
                      disabled={isLocked || isAuthing}
                      className="p-2 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors focus:outline-none disabled:opacity-50"
                      aria-label={showPin ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    >
                      {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={!canSubmit}
              className={`w-full flex justify-center items-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold transition-colors ${
                isAuthing
                  ? 'bg-blue-500 text-white cursor-wait'
                  : !canSubmit || isLocked
                  ? 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-not-allowed border border-slate-300 dark:border-slate-600'
                  : 'bg-blue-600 hover:bg-blue-700 text-white border border-blue-600 hover:border-blue-700'
              }`}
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
          </form>
        </div>
      </div>
    </div>
  );
}
