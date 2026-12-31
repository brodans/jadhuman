import React, { useState, useEffect, useReducer, useRef } from 'react';
import { AlertCircle, Check, Eye, EyeOff, Loader2, Lock, Moon, ShieldAlert, Sun, User } from 'lucide-react';
import { LoginBlockedError, signInWithUsername } from '../lib/auth';
import { sanitizeString } from '../lib/userManager';
import { useAppContext } from '../context/AppContext';
import { clearSessionByRole } from '../lib/sessionManager';
import { useKeyboardLayout } from '../hooks/useKeyboardLayout';
import PullToRefresh from './PullToRefresh';
import SkyScene from './SkyScene';
import LoginEmblem from './ui/LoginEmblem';

interface LoginScreenProps {
  onLogin: () => void;
  isDarkMode: boolean;
  toggleDarkMode: () => void;
}

// ─── Rate limiting di perangkat (localStorage + cookie). Batas utamanya ada di Firebase Auth. ───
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

/** Hitungan gagal hanya direset setelah masa kunci lewat, bukan setiap halaman dimuat ulang. */
function remainingAttempts(guard: GuardState): number {
  if (guard.cooldownUntil > Date.now()) return Math.max(guard.attempts, MAX_ATTEMPTS);
  return guard.cooldownUntil > 0 ? 0 : guard.attempts;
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

function getGreetingWIB(): string {
  const hour = (new Date().getUTCHours() + 7) % 24;
  if (hour >= 4 && hour < 11) return 'Selamat pagi';
  if (hour >= 11 && hour < 15) return 'Selamat siang';
  if (hour >= 15 && hour < 19) return 'Selamat sore';
  return 'Selamat malam';
}

// ─── Main Component ──────────────────────────────────────────────
export default function LoginScreen({ onLogin, isDarkMode, toggleDarkMode }: LoginScreenProps) {
  const { setCurrentUser } = useAppContext();

  const [state, dispatch] = useReducer(authReducer, {
    status: 'IDLE', username: '', pin: '',
    attempts: 0, cooldownUntil: null, lockLevel: 0, errorMessage: null,
  });

  const [showPin, setShowPin] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const authInFlight = useRef(false);
  const shellRef = useRef<HTMLDivElement>(null);
  useKeyboardLayout(shellRef);

  useEffect(() => {
    // Synchronous local guard (localStorage + cookie) so refresh/clear-cache-resistance is immediate.
    const localGuard = pickStricterGuard(readLocalGuard(), parseGuard(readCookie(CK_GUARD)));
    if (localGuard.cooldownUntil > Date.now() || localGuard.attempts > 0 || localGuard.lockLevel > 0) {
      // Normalize expired cooldown but keep lockLevel for escalation.
      const normalized: GuardState = {
        attempts: remainingAttempts(localGuard),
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
      dispatch({ type: 'AUTH_FAILED', payload: { attempts: state.attempts, lockLevel: state.lockLevel, cooldownUntil: null, errorMsg: 'Isi username dan kata sandi dulu.' } });
      return;
    }

    authInFlight.current = true;
    dispatch({ type: 'START_AUTH' });
    const t0 = Date.now();

    try {
      const account = await signInWithUsername(uname, pass);

      const elapsed = Date.now() - t0;
      if (elapsed < MIN_AUTH_DELAY_MS) {
        await new Promise(r => setTimeout(r, MIN_AUTH_DELAY_MS - elapsed));
      }

      clearGuardLocal();
      clearSessionByRole(account.role === 'admin' ? 'user' : 'admin');
      setCurrentUser(account);
      dispatch({ type: 'AUTH_SUCCESS' });
      setTimeout(() => onLogin(), 900);
    } catch (err: any) {
      const elapsed = Date.now() - t0;
      if (elapsed < MIN_AUTH_DELAY_MS) {
        await new Promise(r => setTimeout(r, MIN_AUTH_DELAY_MS - elapsed));
      }

      // Gangguan jaringan/Firestore bukan kredensial salah: jangan kurangi jatah percobaan.
      if (err?.message !== 'invalid_credentials') {
        console.error('Login gagal karena gangguan koneksi:', err);
        dispatch({
          type: 'AUTH_FAILED',
          payload: { attempts: state.attempts, lockLevel: state.lockLevel, cooldownUntil: null, errorMsg: err instanceof LoginBlockedError ? err.message : 'Tidak dapat terhubung ke server. Periksa koneksi internet lalu coba lagi.' },
        });
        return;
      }

      // Merge with persisted guard (in case local storage was cleared mid-session)
      const persisted = pickStricterGuard(readLocalGuard(), parseGuard(readCookie(CK_GUARD)));
      const baseAttempts = Math.max(state.attempts, persisted.attempts || 0);
      const baseLockLevel = Math.max(state.lockLevel, persisted.lockLevel || 0);
      const nextAttempts = baseAttempts + 1;

      if (nextAttempts >= MAX_ATTEMPTS) {
        const lockUntil = Date.now() + nextCooldownMs(baseLockLevel);
        const nextGuard: GuardState = { attempts: nextAttempts, cooldownUntil: lockUntil, lockLevel: baseLockLevel + 1 };
        persistGuardLocal(nextGuard);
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
  const isSuccess = state.status === 'SUCCESS';
  const isBusy    = isAuthing || isSuccess;

  return (
    <div ref={shellRef} className="login-shell font-sans antialiased">
      <SkyScene isDark={isDarkMode} />

      <PullToRefresh className="login-brand" scrollSelector="[data-ptr-scroll]" indicator="top">
        <div className="login-brand-inner">
          <LoginEmblem busy={isAuthing} />
          <p className="login-brand-name">JADHUMAN</p>
          <p className="login-brand-desc">Jaringan Administrasi dan Manajemen Absensi</p>
        </div>
      </PullToRefresh>

      <main data-ptr-scroll="1" className="login-sheet hide-scrollbar">
        <button
          type="button"
          onClick={toggleDarkMode}
          className="login-icon-btn login-theme"
          aria-label={isDarkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
        >
          {isDarkMode ? <Sun className="size-5" /> : <Moon className="size-5" />}
        </button>

        <section className="login-panel" aria-labelledby="login-heading">
          <h1 id="login-heading" className="login-title">{getGreetingWIB()}</h1>
          <p className="login-subtitle">Masuk dengan akun JADHUMAN</p>

          <form onSubmit={handleAuthentication} noValidate>
            {state.errorMessage && (
              <div role="alert" className="login-alert" data-tone={isLocked ? 'locked' : 'error'}>
                {isLocked ? <ShieldAlert aria-hidden="true" /> : <AlertCircle aria-hidden="true" />}
                <span>{state.errorMessage}</span>
              </div>
            )}

            <div className="login-field">
              <label htmlFor="login-username">Username</label>
              <div className="login-field-control has-icon">
                <User className="login-input-icon" aria-hidden="true" />
                <input
                  id="login-username"
                  type="text"
                  value={state.username}
                  disabled={isLocked || isBusy}
                  onChange={e => dispatch({ type: 'SET_USERNAME', payload: e.target.value })}
                  autoComplete="username"
                  spellCheck={false}
                  autoCorrect="off"
                  autoCapitalize="none"
                  enterKeyHint="next"
                  placeholder="Masukkan username"
                />
              </div>
            </div>

            <div className="login-field">
              <label htmlFor="login-password">Kata sandi</label>
              <div className="login-field-control has-icon">
                <Lock className="login-input-icon" aria-hidden="true" />
                <input
                  id="login-password"
                  type={showPin ? 'text' : 'password'}
                  value={state.pin}
                  disabled={isLocked || isBusy}
                  onChange={e => dispatch({ type: 'SET_PIN', payload: e.target.value })}
                  autoComplete="current-password"
                  spellCheck={false}
                  autoCorrect="off"
                  autoCapitalize="none"
                  enterKeyHint="go"
                  placeholder="Masukkan kata sandi"
                />
                <button
                  type="button"
                  onMouseDown={e => e.preventDefault()} // fokus tetap di kolom agar keyboard tidak menutup
                  onClick={() => setShowPin(!showPin)}
                  disabled={isLocked || isBusy}
                  className="login-icon-btn login-reveal"
                  aria-label={showPin ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                >
                  {showPin ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={isLocked || isBusy} className="login-submit" data-state={state.status}>
              {isAuthing ? (
                <><Loader2 className="size-5 animate-spin" aria-hidden="true" /> Memeriksa akun...</>
              ) : isSuccess ? (
                <><Check className="size-5" aria-hidden="true" /> Berhasil, membuka aplikasi</>
              ) : isLocked ? (
                <>Coba lagi dalam {fmtTime(timeLeft)}</>
              ) : 'Masuk'}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
