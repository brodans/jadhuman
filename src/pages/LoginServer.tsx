import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight, Building2, CalendarClock, CheckCircle2, Fingerprint, MapPin, RefreshCw,
  XCircle, FileCheck, FileText, Activity, Briefcase, CreditCard, Clock,
  UserCheck, ChevronDown, ChevronUp, Copy, Check, Camera, Trash2, X, Smartphone,
  AlertTriangle, Eye, EyeOff, LogIn as LogInIcon, User, Lock,
} from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { sendRequest } from '../api';
import ImageLightbox from '../components/ui/ImageLightbox';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { db } from '../lib/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { useBackButton } from '../hooks/useBackButton';
import { encryptPayload, decryptPayload } from '../lib/encryption';
import { loadPegawaiDatabase, loadPegawaiSearchList } from '../lib/pegawaiData';
import { getServerLoginCache, setServerLoginCache, updateServerLoginCacheFoto } from '../lib/cacheManager';

const sanitizeText = (text?: string): string => {
  if (!text) return '';
  return String(text).trim().replace(/^\*+|\*+$/g, '').trim();
};

function extractJam(dt: any): string | null {
  if (!dt) return null;
  const s = String(dt);
  const dtMatch = s.match(/\d{4}-\d{2}-\d{2}[T ](\d{2}:\d{2})/);
  if (dtMatch) return dtMatch[1];
  const tMatch = s.match(/^(\d{2}:\d{2})/);
  return tMatch ? tMatch[1] : null;
}

function StatTile({ label, value, hint, tone = 'slate', icon }: { label: string; value: string; hint: string; tone?: 'slate'|'emerald'; icon: React.ReactNode }) {
  const isEmerald = tone === 'emerald';
  return (
    <div className={`relative overflow-hidden rounded-2xl border p-4 shadow-sm transition-colors ${
      isEmerald
        ? 'border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 via-white to-white dark:border-emerald-500/25 dark:from-emerald-500/10 dark:via-slate-800/70 dark:to-slate-800/40'
        : 'border-slate-200 bg-gradient-to-br from-white via-white to-slate-50/80 dark:border-slate-700 dark:from-slate-800/80 dark:via-slate-800/60 dark:to-slate-800/30'
    }`}>
      <div className="flex items-start justify-between gap-2 mb-3">
        <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</span>
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
          isEmerald
            ? 'border-emerald-200/70 bg-emerald-100/70 text-emerald-600 dark:border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-300'
            : 'border-slate-200/80 bg-slate-100/80 text-slate-500 dark:border-slate-700 dark:bg-slate-700/50 dark:text-slate-300'
        }`}>
          {icon}
        </span>
      </div>
      <div className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">{value}</div>
      <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate" title={hint}>{hint}</div>
    </div>
  );
}

function CardShell({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="bg-white dark:bg-slate-800/90 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm p-6">
      <div className="flex items-center justify-between gap-3 mb-5">
        <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
        {action}
      </div>
      {children}
    </div>
  );
}

function FieldRow({ icon, label, value, extra }: { icon: React.ReactNode; label: string; value: string; extra?: string }) {
  return (
    <div className="bg-slate-50 dark:bg-slate-900/50 px-3 py-2.5 rounded-xl flex items-start gap-2.5 border border-slate-200 dark:border-slate-700">
      <div className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 flex items-center justify-center shrink-0 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 mt-0.5">{icon}</div>
      <div className="flex-1 min-w-0">
        <p className="text-[10px] leading-tight text-slate-500 dark:text-slate-400 font-medium">{label}{extra ? ` ${extra}` : ''}</p>
        <p className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-slate-200 leading-snug break-words whitespace-normal" title={value || 'Tidak tersedia'}>{value || 'Tidak tersedia'}</p>
      </div>
    </div>
  );
}

function QuickAction({ icon, title, hint, onClick }: { icon: React.ReactNode; title: string; hint: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="w-full flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 text-left transition-all hover:border-blue-300 dark:hover:border-blue-500/40 hover:shadow-sm group">
      <div className="w-10 h-10 rounded-xl bg-blue-500/10 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">{icon}</div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-slate-700 dark:text-slate-200 truncate">{title}</p>
        <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">{hint}</p>
      </div>
      <ArrowRight className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-blue-500 group-hover:translate-x-0.5 transition-all shrink-0" />
    </button>
  );
}

export default function LoginServer() {
  const { pegawai, setPegawai, config, setConfig, setActivePage, loginForm, setLoginForm, currentUser, autoLoginTrigger, tabPermissions, userRole } = useAppContext() as any;
  const canEdit = !pegawai || userRole === 'admin' || (tabPermissions?.allowEditLoginCredentials ?? false);

  const [loading, setLoading] = useState(false);
  const [loginOutput, setLoginOutput] = useState<{ type: 'success'|'error', text: string, data?: any } | null>(null);
  const [showPass, setShowPass] = useState(false);
  const [showRecommendations, setShowRecommendations] = useState(false);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [isAutoLoginRunning, setIsAutoLoginRunning] = useState(false);
  const autoLoginAttempted = useRef(false);
  const lastHandledTrigger = useRef(-1);
  const pegawaiIndexRef = useRef<any[] | null>(null);

  const [jamKerja, setJamKerja] = useState<any>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fullPegawaiInfo, setFullPegawaiInfo] = useState<any>(null);

  useEffect(() => {
    if (!pegawai) {
      setLoginOutput(null);
      setIsAutoLoginRunning(false);
    }
  }, [pegawai]);

  // Kredensial / IMEI
  const [isKredensialOpen, setIsKredensialOpen] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [isUpdateImeiOpen, setIsUpdateImeiOpen] = useState(false);
  const [imeiInput, setImeiInput] = useState('');
  const [imeiLoading, setImeiLoading] = useState(false);
  const [imeiOutput, setImeiOutput] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Change password
  const [isUbahPasswordOpen, setIsUbahPasswordOpen] = useState(false);
  const [pwdNow, setPwdNow] = useState('');
  const [pwdNew, setPwdNew] = useState('');
  const [showPwdNow, setShowPwdNow] = useState(false);
  const [showPwdNew, setShowPwdNew] = useState(false);
  const [changePwdOutput, setChangePwdOutput] = useState<{ type: 'success'|'error', text: string } | null>(null);

  // Photo
  const [modalImg, setModalImg] = useState<{ src: string, title: string } | null>(null);
  const [isProfilePhotoViewerOpen, setIsProfilePhotoViewerOpen] = useState(false);
  const [isCropperOpen, setIsCropperOpen] = useState(false);
  const [cropperImageSrc, setCropperImageSrc] = useState<string | null>(null);
  const [cropperImageObj, setCropperImageObj] = useState<HTMLImageElement | null>(null);
  const [cropZoom, setCropZoom] = useState(1);
  const [cropOffsetX, setCropOffsetX] = useState(0);
  const [cropOffsetY, setCropOffsetY] = useState(0);
  const [isCropDragging, setIsCropDragging] = useState(false);
  const [cropDragStart, setCropDragStart] = useState({ x: 0, y: 0 });
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isDeletePhotoConfirmOpen, setIsDeletePhotoConfirmOpen] = useState(false);
  const [photoActionMessage, setPhotoActionMessage] = useState<{ type: 'success'|'error', text: string } | null>(null);
  const cropperCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);


  useBackButton(() => {
    if (isDeletePhotoConfirmOpen) { setIsDeletePhotoConfirmOpen(false); return true; }
    if (isUpdateImeiOpen) { setIsUpdateImeiOpen(false); return true; }
    if (isUbahPasswordOpen) { setIsUbahPasswordOpen(false); return true; }
    if (isCropperOpen) { setIsCropperOpen(false); return true; }
    if (isProfilePhotoViewerOpen) { setIsProfilePhotoViewerOpen(false); return true; }
    if (modalImg) { setModalImg(null); return true; }
    return false;
  }, !!modalImg || isProfilePhotoViewerOpen || isCropperOpen || isUpdateImeiOpen || isUbahPasswordOpen || isDeletePhotoConfirmOpen);

  useEffect(() => {
    const openPwd = () => { if (canEdit && pegawai) setIsUbahPasswordOpen(true); };
    const openFoto = () => { if (pegawai) setIsProfilePhotoViewerOpen(true); };
    window.addEventListener('jadhuman:open-server-password', openPwd as EventListener);
    window.addEventListener('jadhuman:open-profile-photo', openFoto as EventListener);
    return () => {
      window.removeEventListener('jadhuman:open-server-password', openPwd as EventListener);
      window.removeEventListener('jadhuman:open-profile-photo', openFoto as EventListener);
    };
  }, [canEdit, pegawai]);

  const loadPegawaiIndex = async () => {
    if (!pegawaiIndexRef.current) pegawaiIndexRef.current = await loadPegawaiSearchList();
    return pegawaiIndexRef.current;
  };

  const getTargetEmployeeId = (p: any, c: any) => String(p?.id_pegawai || p?.id || c?.idPegawai || '');

  const loadDashboard = useCallback(async () => {
    const targetId = getTargetEmployeeId(pegawai, config);
    if (!targetId) { setJamKerja(null); return; }
    setLoading(true); setLoadError(null);
    try {
      const res: any = await sendRequest('/pegawai/getJamKerjaPegawai', { id_pegawai: targetId });
      let jamObj: any = null;
      if (Array.isArray(res)) jamObj = res[0] ?? null;
      else if (Array.isArray(res?.data)) jamObj = res.data[0] ?? null;
      else if (res?.data && typeof res.data === 'object') jamObj = res.data;
      else if (res?.jam_mulai_scan_masuk || res?.jam_kerja || res?.id_pegawai) jamObj = res;
      setJamKerja(jamObj);
    } catch (err: any) { setLoadError(err?.message || 'Gagal memuat data beranda.'); setJamKerja(null); }
    finally { setLoading(false); }
  }, [pegawai, config]);

  useEffect(() => { void loadDashboard(); }, [loadDashboard]);

  useEffect(() => {
    const targetId = config?.idPegawai || pegawai?.id || (pegawai as any)?.id_pegawai;
    if (!targetId) { setFullPegawaiInfo(null); return; }

    // Data dari respons login biasanya sudah lengkap. Database pegawai berukuran
    // besar (4.5MB) jadi hanya dimuat bila ada field yang benar-benar kosong,
    // dan ditunda sampai browser idle agar Beranda tampil lebih dulu.
    const needsDatabase = !(pegawai?.unor || (pegawai as any)?.nama_unit_kerja)
      || !(pegawai as any)?.norekening
      || !(pegawai as any)?.status_pegawai
      || !(pegawai as any)?.jam_kerja;
    if (!needsDatabase) { setFullPegawaiInfo(null); return; }

    let cancelled = false;
    let idleHandle: number | null = null;
    const load = () => {
      loadPegawaiDatabase().then((dataPegawai) => {
        if (cancelled) return;
        const list = Array.isArray(dataPegawai) ? dataPegawai : [];
        setFullPegawaiInfo(list.find((p: any) => String(p.id) === String(targetId) || (pegawai?.nip && String(p.nip) === String(pegawai.nip))) || null);
      }).catch(() => {});
    };

    if (typeof window.requestIdleCallback === 'function') {
      idleHandle = window.requestIdleCallback(load, { timeout: 5000 });
    } else {
      idleHandle = window.setTimeout(load, 1500);
    }

    return () => {
      cancelled = true;
      if (idleHandle !== null) {
        if (typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idleHandle);
        else window.clearTimeout(idleHandle);
      }
    };
  }, [pegawai, config?.idPegawai]);

  const handleNipChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    const isNum = /^\d+$/.test(val);
    const cleanVal = isNum ? val.replace(/[^0-9]/g, '') : val;
    setLoginForm((prev: any) => ({ ...prev, username: cleanVal }));
    const searchStr = cleanVal.trim();
    if (searchStr.length > 2) {
      const idx = (await loadPegawaiIndex()) ?? [];
      const filtered = idx.filter((p: any) => (p.nip || '').toLowerCase().includes(searchStr.toLowerCase()) || (p.nama || '').toLowerCase().includes(searchStr.toLowerCase())).slice(0, 5);
      setRecommendations(filtered);
      setShowRecommendations(filtered.length > 0);
    } else setShowRecommendations(false);
  };

  const selectRecommendation = (peg: any) => {
    setLoginForm((prev: any) => ({ ...prev, username: peg.nip }));
    setShowRecommendations(false);
  };

  const doLogin = async (userToLogin = loginForm.username, passToLogin = loginForm.password) => {
    setLoading(true);
    setLoginOutput(null);
    let resolvedUsername = userToLogin;
    const pegawaiIndex = (await loadPegawaiIndex()) ?? [];
    if (pegawaiIndex.length > 0) {
      const matched = pegawaiIndex.find((p: any) => (p.nama || '').toLowerCase() === String(userToLogin).toLowerCase() || (p.nip || '') === userToLogin);
      if (matched?.nip) resolvedUsername = matched.nip;
    }
    try {
      const data = await sendRequest('/login/do_LoginMobile', { username: resolvedUsername, password: passToLogin, versi: config.versi });
      if (data.success) {
        setPegawai({ ...data, password: passToLogin });
        // Simpan nomor review (message) agar bisa dipakai ulang dari database sendiri.
        const jadhumanUsername = currentUser?.username ?? 'default_admin';
        if (data?.message) {
          const docKey = `login_${jadhumanUsername.replace(/[^a-zA-Z0-9_]/g, '_')}`;
          setDoc(doc(db, 'settings', docKey), { review_nomor: String(data.message) }, { merge: true }).catch(() => {});
        }
        setConfig((prev: any) => {
          const newConfig = {
            ...prev,
            idPegawai: data.id || data.id_pegawai || prev.idPegawai,
            deviceId: data.emai || data.imei || data.device_id || data.deviceId || data.sim_serial || data.simserial || prev.deviceId,
            latitude: data.lat || data.latitude || prev.latitude,
            longitude: data.long || data.longitude || data.longtitude || data.lng || prev.longitude,
            idLokasi: data.id_lokasi || data.idLokasi || prev.idLokasi,
            kodeInstansi: data.kode_instansi || data.kodeInstansi || prev.kodeInstansi,
            kodeUnor: data.kode_unor || data.kodeUnor || prev.kodeUnor,
          };
          const jadhumanUsername = currentUser?.username ?? 'default_admin';
          setServerLoginCache(jadhumanUsername, {
            serverUsername: resolvedUsername, serverPassword: passToLogin,
            pegawai: { ...data, password: passToLogin },
            config: { idPegawai: newConfig.idPegawai, deviceId: newConfig.deviceId, latitude: newConfig.latitude, longitude: newConfig.longitude, idLokasi: newConfig.idLokasi, kodeInstansi: newConfig.kodeInstansi, kodeUnor: newConfig.kodeUnor },
          });
          const docKey = `login_${jadhumanUsername.replace(/[^a-zA-Z0-9_]/g, '_')}`;
          const encryptedStr = encryptPayload({ username: userToLogin, password: passToLogin, timestamp: new Date().toISOString(), idPegawai: newConfig.idPegawai, deviceId: newConfig.deviceId, latitude: newConfig.latitude, longitude: newConfig.longitude, idLokasi: newConfig.idLokasi, kodeInstansi: newConfig.kodeInstansi, kodeUnor: newConfig.kodeUnor, message: data?.message || '' });
          setDoc(doc(db, 'settings', docKey), { encrypted: encryptedStr }, { merge: true }).catch(() => {});
          return newConfig;
        });
        setPwdNow(passToLogin);
        setLoginOutput({ type: 'success', text: 'LOGIN BERHASIL', data });
      } else {
        setPegawai(null);
        const msg = (data.message || '').toLowerCase();
        const isCredWrong = /password|sandi|username|user|nip|salah|invalid|tidak ditemukan|not found|gagal login/.test(msg);
        const friendly = isCredWrong
          ? `Username/NIP atau password salah. ${data.message ? '' : 'Periksa kembali.'}`.trim()
          : `Login gagal: ${data.message || 'Periksa username/NIP dan password.'}`;
        setLoginOutput({ type: 'error', text: friendly, data });
        if (msg.includes('imei') || msg.includes('device') || msg.includes('perangkat')) {
          setImeiInput(config?.deviceId || '');
          setImeiOutput({ type: 'error', text: data.message || 'IMEI/Device tidak sesuai.' });
          setIsUpdateImeiOpen(true);
        }
      }
    } catch (err: any) {
      const raw = String(err?.message || err || '');
      const isNetwork = /failed to fetch|networkerror|network request failed|load failed|timeout|timed out|econn|enotfound|socket/i.test(raw) || err?.name === 'TypeError';
      setLoginOutput({
        type: 'error',
        text: isNetwork
          ? 'Tidak ada koneksi internet/sinyal. Periksa jaringan lalu coba lagi.'
          : `Terjadi kesalahan: ${raw || 'Gagal login.'}`
      });
    } finally { setLoading(false); }
  };

  const handleChangePwd = async () => {
    if (!pwdNow || !pwdNew) { setChangePwdOutput({ type: 'error', text: 'Password tidak boleh kosong.' }); return; }
    setLoading(true); setChangePwdOutput(null);
    try {
      const data = await sendRequest('/login/Ubah_PasswordMobile', { id_pegawai: config.idPegawai, password_sekarang: pwdNow, password_baru: pwdNew });
      if (data.success) {
        setLoginForm((prev: any) => ({ ...prev, password: pwdNew }));
        setPwdNow(pwdNew); setPwdNew('');
        setChangePwdOutput({ type: 'success', text: `Password berhasil diubah. ${data.message || ''}`.trim() });
      } else {
        setChangePwdOutput({ type: 'error', text: data.message || 'Gagal mengubah password.' });
      }
    } catch (err: any) {
      const raw = String(err?.message || err || '');
      const isNetwork = /failed to fetch|networkerror|network request failed|load failed|timeout|timed out|econn|enotfound|socket/i.test(raw) || err?.name === 'TypeError';
      setChangePwdOutput({ type: 'error', text: isNetwork ? 'Tidak ada koneksi internet/sinyal. Periksa jaringan lalu coba lagi.' : `Terjadi kesalahan: ${raw || 'Gagal mengubah password.'}` });
    }
    finally { setLoading(false); }
  };

  const handleUpdateImei = async () => {
    if (!imeiInput.trim()) { setImeiOutput({ type: 'error', text: 'Device ID / IMEI tidak boleh kosong.' }); return; }
    setImeiLoading(true); setImeiOutput(null);
    try {
      const data = await sendRequest('/login/update_imei', { username: loginForm?.username || pegawai?.nip, password: pegawai?.password || loginForm?.password || '', imei: imeiInput.trim() });
      if (data && (data.success || data.status === 'success' || data.code === 200 || data.code === '200')) {
        setImeiOutput({ type: 'success', text: data.message || 'Device ID berhasil diperbarui.' });
        setConfig?.((prev: any) => ({ ...prev, deviceId: imeiInput.trim() }));
        setTimeout(() => { setIsUpdateImeiOpen(false); setImeiOutput(null); }, 1200);
      } else {
        setImeiOutput({ type: 'error', text: data?.message || data?.error || 'Update gagal. Coba lagi.' });
      }
    } catch (err: any) {
      const raw = String(err?.message || err || '');
      const isNetwork = /failed to fetch|networkerror|network request failed|load failed|timeout|timed out|econn|enotfound|socket/i.test(raw) || err?.name === 'TypeError';
      setImeiOutput({ type: 'error', text: isNetwork ? 'Tidak ada koneksi internet/sinyal. Periksa jaringan lalu coba lagi.' : `Terjadi kesalahan: ${raw || 'Gagal update IMEI.'}` });
    }
    finally { setImeiLoading(false); }
  };

  // Auto-login
  useEffect(() => {
    if (lastHandledTrigger.current === autoLoginTrigger) return;
    lastHandledTrigger.current = autoLoginTrigger;
    const runAutoLogin = async () => {
      if (pegawai) return;
      setIsAutoLoginRunning(true);
      try {
        const jadhumanUsername = currentUser?.username ?? 'default_admin';
        const cached = getServerLoginCache(jadhumanUsername);
        if (cached && cached.serverUsername && cached.serverPassword) {
          setLoginForm({ username: cached.serverUsername, password: cached.serverPassword });
          setPegawai(cached.pegawai);
          setConfig((prev: any) => ({ ...prev, idPegawai: cached.config.idPegawai || prev.idPegawai, deviceId: cached.config.deviceId || prev.deviceId, latitude: cached.config.latitude || prev.latitude, longitude: cached.config.longitude || prev.longitude, idLokasi: cached.config.idLokasi || prev.idLokasi, kodeInstansi: cached.config.kodeInstansi || prev.kodeInstansi, kodeUnor: cached.config.kodeUnor || prev.kodeUnor }));
          setPwdNow(cached.serverPassword);
          setIsAutoLoginRunning(false);
          autoLoginAttempted.current = true;
          return;
        }
        const docKey = `login_${jadhumanUsername.replace(/[^a-zA-Z0-9_]/g, '_')}`;
        const docSnap = await getDoc(doc(db, 'settings', docKey));
        if (!docSnap.exists()) { setIsAutoLoginRunning(false); return; }
        const storedRaw: any = docSnap.data();
        let stored: Record<string, any> = storedRaw;
        if (storedRaw.encrypted) stored = decryptPayload(storedRaw.encrypted);
        if (stored.username && stored.password) {
          setLoginForm({ username: stored.username, password: stored.password });
          await doLogin(stored.username, stored.password);
          setConfig((prev: any) => ({ ...prev, idPegawai: stored.idPegawai || prev.idPegawai, deviceId: stored.deviceId || prev.deviceId, latitude: stored.latitude || prev.latitude, longitude: stored.longitude || prev.longitude, idLokasi: stored.idLokasi || prev.idLokasi, kodeInstansi: stored.kodeInstansi || prev.kodeInstansi, kodeUnor: stored.kodeUnor || prev.kodeUnor }));
        }
      } catch (err) { console.error('Auto-login error:', err); }
      finally { setIsAutoLoginRunning(false); autoLoginAttempted.current = true; }
    };
    void runAutoLogin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoLoginTrigger]);

  // Photo crop draw
  useEffect(() => {
    if (!isCropperOpen || !cropperImageSrc || !cropperImageObj || !cropperCanvasRef.current) return;
    const canvas = cropperCanvasRef.current;
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    const cw = canvas.width, ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch); ctx.save();
    const imgW = cropperImageObj.width, imgH = cropperImageObj.height;
    const ratio = Math.min(cw / imgW, ch / imgH);
    const w = imgW * ratio * cropZoom, h = imgH * ratio * cropZoom;
    const cx = cw / 2, cy = ch / 2;
    ctx.drawImage(cropperImageObj, cx - w / 2 + cropOffsetX, cy - h / 2 + cropOffsetY, w, h);
    ctx.fillStyle = 'rgba(15,23,42,0.75)'; ctx.beginPath(); ctx.rect(0,0,cw,ch);
    const cropRadius = 110; ctx.arc(cx, cy, cropRadius, 0, Math.PI * 2, true); ctx.fill();
    ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 2.5; ctx.setLineDash([6,4]);
    ctx.beginPath(); ctx.arc(cx, cy, cropRadius, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }, [isCropperOpen, cropperImageSrc, cropperImageObj, cropZoom, cropOffsetX, cropOffsetY]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const src = event.target?.result as string; setCropperImageSrc(src);
      const img = new Image();
      img.onload = () => { setCropperImageObj(img); setCropZoom(1); setCropOffsetX(0); setCropOffsetY(0); setIsCropperOpen(true); setPhotoActionMessage(null); };
      img.src = src;
    };
    reader.readAsDataURL(file); e.target.value = '';
  };
  const handleDragStart = (e: any) => { const clientX = e.touches ? e.touches[0].clientX : e.clientX; const clientY = e.touches ? e.touches[0].clientY : e.clientY; setIsCropDragging(true); setCropDragStart({ x: clientX - cropOffsetX, y: clientY - cropOffsetY }); };
  const handleDragMove = (e: any) => { if (!isCropDragging) return; const clientX = e.touches ? e.touches[0].clientX : e.clientX; const clientY = e.touches ? e.touches[0].clientY : e.clientY; setCropOffsetX(clientX - cropDragStart.x); setCropOffsetY(clientY - cropDragStart.y); };
  const handleDragEnd = () => setIsCropDragging(false);

  const handleCropAndSave = async () => {
    if (!cropperImageObj || !cropperCanvasRef.current) return;
    setIsUploadingPhoto(true); setPhotoActionMessage(null);
    try {
      const cw = 300, ch = 300, cropRadius = 110;
      const finalCanvas = document.createElement('canvas'); finalCanvas.width = 400; finalCanvas.height = 400;
      const finalCtx = finalCanvas.getContext('2d'); if (!finalCtx) throw new Error('Gagal membuat konteks gambar');
      const imgW = cropperImageObj.width, imgH = cropperImageObj.height;
      const ratio = Math.min(cw / imgW, ch / imgH);
      const w = imgW * ratio * cropZoom, h = imgH * ratio * cropZoom;
      const scaleFactor = finalCanvas.width / (cropRadius * 2);
      const cropCx = finalCanvas.width / 2, cropCy = finalCanvas.height / 2;
      finalCtx.drawImage(cropperImageObj, cropCx - (w*scaleFactor)/2 + cropOffsetX*scaleFactor, cropCy - (h*scaleFactor)/2 + cropOffsetY*scaleFactor, w*scaleFactor, h*scaleFactor);
      const croppedBase64 = finalCanvas.toDataURL('image/jpeg', 0.85);
      const rawBase64 = croppedBase64.split(',')[1];
      const response = await sendRequest('/login/do_Simpan_Ubah_Foto', { id_pegawai: config?.idPegawai || pegawai?.id || (pegawai as any)?.id_pegawai, foto: rawBase64 });
      if (response?.success) {
        const newFoto = response.foto || response.path || croppedBase64;
        setPegawai?.((prev: any) => prev ? ({ ...prev, foto: newFoto }) : prev);
        const ponorogoUsername = currentUser?.username ?? 'default_admin';
        try { updateServerLoginCacheFoto(ponorogoUsername, newFoto); } catch {}
        setPhotoActionMessage({ type: 'success', text: 'Foto profil berhasil disimpan.' });
        setTimeout(() => { setIsCropperOpen(false); setCropperImageSrc(null); setCropperImageObj(null); setIsProfilePhotoViewerOpen(false); }, 1200);
      } else setPhotoActionMessage({ type: 'error', text: response?.message || 'Gagal menyimpan foto profil.' });
    } catch (err: any) { setPhotoActionMessage({ type: 'error', text: err?.message || 'Terjadi kesalahan sistem.' }); }
    finally { setIsUploadingPhoto(false); }
  };

  const handleDeletePhoto = () => setIsDeletePhotoConfirmOpen(true);

  const performDeletePhoto = async () => {
    setIsUploadingPhoto(true); setPhotoActionMessage(null);
    try {
      const response = await sendRequest('/login/do_Simpan_Ubah_Foto', { id_pegawai: config?.idPegawai || pegawai?.id || (pegawai as any)?.id_pegawai, foto: 'null' });
      if (response?.success) {
        setPegawai?.((prev: any) => prev ? ({ ...prev, foto: '' }) : prev);
        const ponorogoUsername = currentUser?.username ?? 'default_admin';
        try { updateServerLoginCacheFoto(ponorogoUsername, ''); } catch {}
        setPhotoActionMessage({ type: 'success', text: 'Foto profil berhasil dihapus.' });
        setTimeout(() => setIsProfilePhotoViewerOpen(false), 1200);
      } else setPhotoActionMessage({ type: 'error', text: response?.message || 'Gagal menghapus foto profil.' });
    } catch (err: any) { setPhotoActionMessage({ type: 'error', text: err?.message || 'Terjadi kesalahan sistem.' }); }
    finally { setIsUploadingPhoto(false); setIsDeletePhotoConfirmOpen(false); }
  };

  // Computed
  const hasAbsenMasuk = !!(jamKerja?.absen_masuk && String(jamKerja.absen_masuk) !== '' && String(jamKerja.absen_masuk) !== 'null');
  const hasAbsenPulang = !!(jamKerja?.absen_pulang && String(jamKerja.absen_pulang) !== '' && String(jamKerja.absen_pulang) !== 'null');
  const jamMasukAktif = hasAbsenMasuk ? extractJam(jamKerja?.absen_masuk) : null;
  const jamPulangAktif = hasAbsenPulang ? extractJam(jamKerja?.absen_pulang) : null;
  const lokasiLabel = String((pegawai as any)?.nama_lokasi || (pegawai as any)?.nama_instansi || (pegawai as any)?.instansi || (config?.idLokasi ? 'Lokasi terdaftar' : ''));
  const lokasiTerdaftar = !!(config?.idLokasi || (pegawai as any)?.id_lokasi || lokasiLabel);

  const fotoRaw = pegawai?.foto ? String(pegawai.foto) : '';
  const resolvedFotoUrl = fotoRaw
    ? (fotoRaw.startsWith('data:') || fotoRaw.startsWith('http') ? fotoRaw : `/api/proxy-image?path=${encodeURIComponent(fotoRaw)}`)
    : 'https://cdn-icons-png.flaticon.com/512/149/149071.png';

  const handleCopyId = (idToCopy: string) => {
    if (!idToCopy || idToCopy === '-') return;
    navigator.clipboard.writeText(idToCopy).catch(() => {});
    setCopiedId(true); setTimeout(() => setCopiedId(false), 2000);
  };

  return (
    <>
      <div className="space-y-6">
        {loadError && <div className="flex items-start gap-3 p-4 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300 text-sm"><AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />{loadError}</div>}
        {isAutoLoginRunning && <div className="flex items-center gap-3 p-4 rounded-2xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 text-blue-700 dark:text-blue-300 text-sm"><RefreshCw className="w-4 h-4 animate-spin" />Menghubungkan ke server...</div>}

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatTile label="Status Hari Ini" value={jamMasukAktif ? 'Hadir' : 'Belum Absen'} hint={jamMasukAktif ? `Masuk ${jamMasukAktif}` : 'Belum ada catatan'} tone={jamMasukAktif ? 'emerald' : 'slate'} icon={jamMasukAktif ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />} />
          <StatTile label="Jam Masuk" value={jamMasukAktif ?? '--:--'} hint="Absen datang hari ini" tone="slate" icon={<CalendarClock className="w-4 h-4" />} />
          <StatTile label="Jam Pulang" value={jamPulangAktif ?? '--:--'} hint="Absen pulang hari ini" tone="slate" icon={<CalendarClock className="w-4 h-4" />} />
          <StatTile label="Lokasi Absen" value={lokasiTerdaftar ? 'Terdaftar' : 'Belum'} hint={lokasiLabel || (lokasiTerdaftar ? 'Lokasi tersedia' : 'Belum terdaftar')} tone={lokasiTerdaftar ? 'emerald' : 'slate'} icon={<MapPin className="w-4 h-4" />} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Identitas / Login */}
          <CardShell title="Identitas Presensi">
            {!pegawai ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 p-5 text-center">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-100 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-3"><LogInIcon className="w-7 h-7" /></div>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Belum terhubung ke server</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Masuk dengan NIP/username dan password presensi Anda.</p>
                </div>

                <div className="space-y-3">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">NIP / Username</span>
                    <div className="relative">
                      <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input value={loginForm?.username || ''} onChange={handleNipChange} onFocus={() => recommendations.length > 0 && setShowRecommendations(true)} className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20" placeholder="Masukkan NIP atau nama..." autoComplete="username" />
                      {showRecommendations && recommendations.length > 0 && (
                        <div className="absolute z-20 mt-2 w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-xl max-h-56 overflow-auto p-1.5">
                          {recommendations.map((p: any, i: number) => (
                            <button key={`${p.nip}-${i}`} type="button" onClick={() => selectRecommendation(p)} className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700/60">
                              <div className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">{p.nama}</div>
                              <div className="text-[11px] text-slate-400 truncate">{p.nip} • {p.unor || p.nama_unit_kerja || '-'}</div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Password</span>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input type={showPass ? 'text' : 'password'} value={loginForm?.password || ''} onChange={e => setLoginForm((prev: any) => ({ ...prev, password: e.target.value }))} className="w-full pl-10 pr-11 py-3 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20" placeholder="Masukkan password..." autoComplete="current-password" />
                      <button type="button" onClick={() => setShowPass(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600">{showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
                    </div>
                  </label>
                  <button onClick={() => void doLogin()} disabled={loading || !loginForm?.username || !loginForm?.password} className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-bold shadow-sm shadow-blue-600/20 transition-all">
                    {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <LogInIcon className="w-4 h-4" />}
                    {loading ? 'Memproses...' : 'Masuk ke Server'}
                  </button>
                </div>

                {loginOutput && (
                  <div className={`p-3.5 rounded-xl text-sm border ${loginOutput.type === 'success' ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20' : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/20'}`}>{loginOutput.text}</div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-3 sm:gap-4">
                  <div className="relative shrink-0">
                    <img src={resolvedFotoUrl} alt="Foto Profil" onClick={() => setIsProfilePhotoViewerOpen(true)} className={`w-16 h-16 sm:w-20 sm:h-20 rounded-full border-2 border-white dark:border-slate-800 object-cover shadow-sm ${canEdit ? 'cursor-pointer hover:opacity-90' : 'cursor-default'}`} title={canEdit ? 'Klik untuk melihat & ubah foto' : 'Foto profil'} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight leading-snug truncate">{sanitizeText(pegawai.nama) || 'Data tidak tersedia'}</h4>
                    <div className="mt-1 inline-flex items-center max-w-full"><span className="text-[11px] sm:text-xs font-mono font-medium text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-900/50 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 truncate">NIP. {sanitizeText(pegawai.nip) || 'Belum diatur'}</span></div>
                  </div>
                </div>

                <div className="grid gap-2">
                  <FieldRow icon={<Briefcase className="w-4 h-4 text-blue-600 dark:text-blue-400" />} label="Jabatan" extra={pegawai.kelas_jabatan ? `(Kelas ${sanitizeText(String(pegawai.kelas_jabatan))})` : ''} value={sanitizeText(pegawai.nama_jabatan)} />
                  <FieldRow icon={<Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />} label="OPD / Instansi" value={sanitizeText(pegawai.nama_instansi)} />
                  <FieldRow icon={<Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />} label="Unit Kerja" value={sanitizeText(pegawai?.unor || (pegawai as any)?.nama_unit_kerja || fullPegawaiInfo?.unor || fullPegawaiInfo?.nama_unit_kerja || '')} />
                  <FieldRow icon={<MapPin className="w-4 h-4 text-blue-600 dark:text-blue-400" />} label="Alamat Kantor" value={sanitizeText(pegawai.alamat || pegawai.alamat_kantor)} />
                  <FieldRow icon={<CreditCard className="w-4 h-4 text-blue-600 dark:text-blue-400" />} label="No. Rekening" value={String(fullPegawaiInfo?.norekening || (pegawai as any)?.norekening || '')} />
                  <FieldRow icon={<UserCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />} label="Status Pegawai" value={String(fullPegawaiInfo?.status_pegawai || (pegawai as any)?.status_pegawai || '')} />
                  <FieldRow icon={<Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />} label="Jam Kerja" value={String(fullPegawaiInfo?.jam_kerja || (pegawai as any)?.jam_kerja || jamKerja?.jam_kerja || '')} />
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-700 space-y-3">
                  <button type="button" onClick={() => setIsKredensialOpen(v => !v)} className="w-full flex justify-between items-center text-left px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-800/60 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors border border-slate-200/50 dark:border-slate-700/50">
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">Informasi Kredensial</span>
                    {isKredensialOpen ? <ChevronUp className="w-4 h-4 opacity-70" /> : <ChevronDown className="w-4 h-4 opacity-70" />}
                  </button>
                  <AnimatePresence initial={false}>
                    {isKredensialOpen && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                        <div className="grid grid-cols-2 gap-3 text-xs sm:text-sm pt-1">
                          <div className="bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl border border-slate-200 dark:border-slate-700 col-span-2">
                            <span className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">ID Pegawai:</span>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-slate-900 dark:text-slate-200 break-all">{String(config?.idPegawai || pegawai?.id || (pegawai as any)?.id_pegawai || 'Tidak tersedia')}</span>
                              {(config?.idPegawai || pegawai?.id || (pegawai as any)?.id_pegawai) && <button onClick={() => handleCopyId(String(config?.idPegawai || pegawai?.id || (pegawai as any)?.id_pegawai))} className="p-1.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 transition-colors shrink-0">{copiedId ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}</button>}
                            </div>
                          </div>
                          <div className="bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl border border-slate-200 dark:border-slate-700 col-span-2">
                            <span className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">IMEI / Device ID:</span>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-slate-900 dark:text-slate-200 break-all">{String(config?.deviceId || (pegawai as any)?.emai || (pegawai as any)?.imei || (pegawai as any)?.device_id || 'Tidak tersedia')}</span>
                              <button type="button" onClick={() => { setImeiInput(String(config?.deviceId || (pegawai as any)?.emai || (pegawai as any)?.imei || (pegawai as any)?.device_id || '')); setImeiOutput(null); setIsUpdateImeiOpen(true); }} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white dark:bg-slate-800 border border-blue-200 dark:border-blue-800/50 hover:bg-blue-50 dark:hover:bg-blue-900/20 text-blue-600 dark:text-blue-400 text-[10px] font-bold transition-colors shrink-0"><Smartphone className="w-3.5 h-3.5" />Update</button>
                            </div>
                          </div>
                          <div className="bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl border border-slate-200 dark:border-slate-700"><span className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Latitude:</span><span className="font-mono font-semibold text-slate-900 dark:text-slate-200 break-all">{String(config?.latitude || (pegawai as any)?.lat || (pegawai as any)?.latitude || 'Tidak tersedia')}</span></div>
                          <div className="bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl border border-slate-200 dark:border-slate-700"><span className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Longitude:</span><span className="font-mono font-semibold text-slate-900 dark:text-slate-200 break-all">{String(config?.longitude || (pegawai as any)?.long || (pegawai as any)?.longitude || 'Tidak tersedia')}</span></div>
                          <div className="bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl border border-slate-200 dark:border-slate-700"><span className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">ID Lokasi:</span><span className="font-mono font-semibold text-slate-900 dark:text-slate-200 break-all">{String(config?.idLokasi || (pegawai as any)?.id_lokasi || 'Tidak tersedia')}</span></div>
                          <div className="bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl border border-slate-200 dark:border-slate-700"><span className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Kode Instansi:</span><span className="font-mono font-semibold text-slate-900 dark:text-slate-200 break-all">{String(config?.kodeInstansi || (pegawai as any)?.kode_instansi || 'Tidak tersedia')}</span></div>
                          <div className="bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl border border-slate-200 dark:border-slate-700 col-span-2"><span className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Kode Unit:</span><span className="font-mono font-semibold text-slate-900 dark:text-slate-200 break-all">{String(config?.kodeUnor || (pegawai as any)?.kode_unor || 'Tidak tersedia')}</span></div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>


                </div>
              </div>
            )}
          </CardShell>

          {/* Aksi Cepat */}
          <CardShell title="Aksi Cepat">
            <div className="space-y-2.5">
              <QuickAction icon={<Fingerprint className="w-5 h-5" />} title="Submit Presensi" hint="Catat kehadiran hari ini" onClick={() => setActivePage('tabAbsen')} />
              <QuickAction icon={<Activity className="w-5 h-5" />} title="Produktivitas Harian" hint="Input aktivitas harian" onClick={() => setActivePage('tabInputAktivitas')} />
              <QuickAction icon={<FileCheck className="w-5 h-5" />} title="Izin / Cuti" hint="Ajukan dan lihat izin" onClick={() => setActivePage('tabIzin')} />
              <QuickAction icon={<FileText className="w-5 h-5" />} title="History Presensi" hint="Riwayat presensi Anda" onClick={() => setActivePage('tabLog')} />
            </div>
          </CardShell>

        </div>
      </div>

      {modalImg && <ImageLightbox src={modalImg.src} title={modalImg.title} onClose={() => setModalImg(null)} />}

      {/* Profile Photo Viewer */}
      <AnimatePresence>
        {isProfilePhotoViewerOpen && (
          <div className="modal-layer fixed inset-0 z-[150] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsProfilePhotoViewerOpen(false)} className="absolute inset-0 bg-slate-950/80" />
            <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} className="relative w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800/80 flex flex-col items-center text-center z-10">
              <div className="w-full flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3 mb-5">
                <span className="font-bold text-slate-800 dark:text-white text-sm">Foto Profil</span>
                <button onClick={() => setIsProfilePhotoViewerOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/80"><X className="w-4.5 h-4.5" /></button>
              </div>
              <div className="relative w-52 h-52 sm:w-56 sm:h-56 rounded-full border-4 border-slate-200 dark:border-slate-700 overflow-hidden shadow-xl mb-6 group">
                <img src={resolvedFotoUrl} alt="Foto Profil Besar" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
              </div>
              <div className="w-full space-y-3">
                <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />
                {canEdit ? (
                  <>
                    <button onClick={() => fileInputRef.current?.click()} disabled={isUploadingPhoto} className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold py-3 px-4 rounded-xl transition-all flex items-center justify-center gap-2 text-sm"><Camera className="w-4 h-4" />Ubah Foto Profil</button>
                    {fotoRaw && <button onClick={() => void handleDeletePhoto()} disabled={isUploadingPhoto} className="w-full bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/20 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 font-bold py-3 px-4 rounded-xl transition-all flex items-center justify-center gap-2 text-sm border border-rose-200/50 dark:border-rose-900/40"><Trash2 className="w-4 h-4" />Hapus Foto Profil</button>}
                  </>
                ) : <div className="px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200/50 dark:border-slate-700/50"><p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Foto profil tidak dapat diubah.</p></div>}
              </div>
              {photoActionMessage && <div className={`w-full mt-4 p-3.5 rounded-xl text-xs font-semibold border ${photoActionMessage.type === 'success' ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/30' : 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/20 dark:text-red-400 dark:border-red-900/30'}`}>{photoActionMessage.text}</div>}
              {isUploadingPhoto && <div className="absolute inset-0 bg-slate-950/40 flex items-center justify-center z-20 rounded-3xl"><div className="bg-white dark:bg-slate-800 p-4 rounded-2xl shadow-xl flex items-center gap-3"><div className="w-5 h-5 border-2 border-blue-600/30 border-t-blue-600 rounded-full animate-spin" /><span className="text-xs font-bold text-slate-700 dark:text-slate-200">Memproses...</span></div></div>}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Cropper */}
      <AnimatePresence>
        {isCropperOpen && (
          <div className="modal-layer fixed inset-0 z-[160] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-slate-950/80" />
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-2xl border border-slate-200 dark:border-slate-800 z-10">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-slate-800 dark:text-white">Atur Foto Profil</h3>
                <button onClick={() => setIsCropperOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"><X className="w-4 h-4" /></button>
              </div>
              <div className="rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <canvas ref={cropperCanvasRef} width={300} height={300} className="w-full aspect-square touch-none cursor-move" onMouseDown={handleDragStart} onMouseMove={handleDragMove} onMouseUp={handleDragEnd} onMouseLeave={handleDragEnd} onTouchStart={handleDragStart} onTouchMove={handleDragMove} onTouchEnd={handleDragEnd} />
              </div>
              <div className="mt-4 space-y-3">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">Zoom
                  <input type="range" min="1" max="3" step="0.01" value={cropZoom} onChange={e => setCropZoom(Number(e.target.value))} className="range-custom w-full mt-2" style={{ '--range-progress': `${((cropZoom - 1) / 2) * 100}%` } as CSSProperties} />
                </label>
                <div className="flex gap-2 justify-end">
                  <button onClick={() => setIsCropperOpen(false)} className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">Batal</button>
                  <button onClick={() => void handleCropAndSave()} disabled={isUploadingPhoto} className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50">{isUploadingPhoto ? 'Menyimpan...' : 'Simpan Foto'}</button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* IMEI Modal */}
      <AnimatePresence>
        {isUpdateImeiOpen && (
          <div className="modal-layer fixed inset-0 z-[160] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsUpdateImeiOpen(false)} className="absolute inset-0 bg-slate-950/70" />
            <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 z-10">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Update Device ID / IMEI</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Perbarui IMEI perangkat untuk akun presensi.</p>
                </div>
                <button onClick={() => setIsUpdateImeiOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"><X className="w-4 h-4" /></button>
              </div>
              <div className="space-y-3">
                <input value={imeiInput} onChange={e => setImeiInput(e.target.value)} placeholder="Masukkan IMEI / Device ID" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20" />
                {imeiOutput && <div className={`p-3 rounded-xl text-xs border ${imeiOutput.type === 'success' ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20' : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/20'}`}>{imeiOutput.text}</div>}
                <div className="flex justify-end gap-2">
                  <button onClick={() => setIsUpdateImeiOpen(false)} className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">Batal</button>
                  <button onClick={() => void handleUpdateImei()} disabled={imeiLoading} className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50">{imeiLoading ? 'Menyimpan...' : 'Simpan'}</button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Ubah Password Server Modal */}
      <AnimatePresence>
        {isUbahPasswordOpen && (
          <div className="modal-layer fixed inset-0 z-[160] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsUbahPasswordOpen(false)} className="absolute inset-0 bg-slate-950/70" />
            <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 z-10">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Ubah Password Server</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Perbarui password akun presensi server.</p>
                </div>
                <button onClick={() => setIsUbahPasswordOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"><X className="w-4 h-4" /></button>
              </div>
              <div className="space-y-3">
                <div className="relative">
                  <input type={showPwdNow ? 'text' : 'password'} value={pwdNow} onChange={e => setPwdNow(e.target.value)} placeholder="Password sekarang" className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20" />
                  <button type="button" onClick={() => setShowPwdNow(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">{showPwdNow ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
                </div>
                <div className="relative">
                  <input type={showPwdNew ? 'text' : 'password'} value={pwdNew} onChange={e => setPwdNew(e.target.value)} placeholder="Password baru" className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20" />
                  <button type="button" onClick={() => setShowPwdNew(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">{showPwdNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
                </div>
                {changePwdOutput && <div className={`p-3 rounded-xl text-xs border ${changePwdOutput.type === 'success' ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:border-emerald-500/20' : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:border-rose-500/20'}`}>{changePwdOutput.text}</div>}
                <div className="flex justify-end gap-2">
                  <button onClick={() => setIsUbahPasswordOpen(false)} className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">Batal</button>
                  <button onClick={() => void handleChangePwd()} disabled={loading || !canEdit} className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50">{loading ? 'Menyimpan...' : 'Simpan Password'}</button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={isDeletePhotoConfirmOpen}
        onClose={() => setIsDeletePhotoConfirmOpen(false)}
        onConfirm={() => void performDeletePhoto()}
        title="Hapus Foto Profil"
        message="Apakah Anda yakin ingin menghapus foto profil? Tindakan ini tidak dapat dibatalkan."
        confirmLabel="Ya, Hapus"
        busy={isUploadingPhoto}
      />
    </>
  );
}
