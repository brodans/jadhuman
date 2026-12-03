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
    <div className="login-sky relative h-[100dvh] overflow-hidden flex flex-col font-sans antialiased">
      <div className="login-sky-glow" aria-hidden="true" />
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

      <header className="relative z-20 w-full px-6 pt-6 sm:px-10 sm:pt-8 flex items-center justify-between">
        <div className="inline-flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-[12px] bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center shadow-md shadow-slate-900/15 dark:shadow-black/20">
            <AppLogo className="w-6 h-6" />
          </div>
          <span className="font-display font-bold text-[19px] tracking-tight text-slate-900 dark:text-slate-100">JADHUMAN</span>
        </div>
        <button
          onClick={toggleDarkMode}
          className="p-2.5 rounded-xl bg-white/70 dark:bg-slate-800/80 border border-white/80 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 backdrop-blur-sm transition-colors shadow-sm"
          aria-label={isDarkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
        >
          {isDarkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </button>
      </header>

      <main className="relative z-10 flex-1 min-h-0 flex items-center justify-center px-4 py-3 sm:py-4 sm:px-6 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <section className="login-card relative w-full max-w-[420px] px-6 py-7 sm:px-8 sm:py-8" aria-labelledby="login-heading">
          <div className="flex justify-center mb-5">
            <div className="login-badge-icon flex items-center justify-center text-slate-800 dark:text-slate-100">
              <AppLogo className="w-7 h-7" />
            </div>
          </div>

          <div className="text-center mb-6">
            <h1 id="login-heading" className="font-display font-bold text-[23px] sm:text-[25px] tracking-tight text-slate-900 dark:text-slate-100 mb-2">
              Masuk ke JADHUMAN
            </h1>
            <p className="text-[13.5px] leading-relaxed text-slate-500 dark:text-slate-400 max-w-[300px] mx-auto">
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

          <form onSubmit={handleAuthentication} className="space-y-3.5 relative" autoComplete="off">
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

            <div>
              <label htmlFor="login-username" className="sr-only">ID Pengguna</label>
              <div className="login-input-wrap flex items-center px-3.5 h-[46px]">
                <User className="w-[18px] h-[18px] text-slate-400 dark:text-slate-500 shrink-0 mr-2.5" />
                <input
                  id="login-username"
                  type="text"
                  value={state.username}
                  disabled={isLocked || isAuthing}
                  onChange={e => dispatch({ type: 'SET_USERNAME', payload: e.target.value })}
                  className="w-full bg-transparent text-[14px] text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none disabled:opacity-50"
                  placeholder="ID Pengguna"
                  autoComplete="username"
                  spellCheck={false}
                  autoCorrect="off"
                  autoCapitalize="none"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label htmlFor="login-password" className="sr-only">Kata Sandi</label>
                {isLocked && (
                  <span className="text-[11px] font-semibold text-red-600 dark:text-red-400 flex items-center gap-1 ml-auto">
                    <Clock className="w-3.5 h-3.5" /> {fmtTime(timeLeft)}
                  </span>
                )}
              </div>
              <div className="login-input-wrap flex items-center px-3.5 h-[46px]">
                <Lock className="w-[18px] h-[18px] text-slate-400 dark:text-slate-500 shrink-0 mr-2.5" />
                <input
                  id="login-password"
                  type={showPin ? 'text' : 'password'}
                  value={state.pin}
                  disabled={isLocked || isAuthing}
                  onChange={e => dispatch({ type: 'SET_PIN', payload: e.target.value })}
                  className="w-full bg-transparent text-[14px] text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none disabled:opacity-50"
                  placeholder={isLocked ? 'Terkunci' : 'Kata Sandi'}
                  autoComplete="current-password"
                  spellCheck={false}
                  autoCorrect="off"
                  autoCapitalize="none"
                />
                <button
                  type="button"
                  onClick={() => setShowPin(!showPin)}
                  disabled={isLocked || isAuthing}
                  className="ml-2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 rounded-md transition-colors disabled:opacity-50"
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
                className="login-btn-primary w-full h-[46px] rounded-[13px] text-white font-semibold text-[14.5px] flex items-center justify-center gap-2"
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
