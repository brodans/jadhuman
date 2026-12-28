import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, CheckCircle2, FileText, Loader2, RefreshCw, Search, Send, UploadCloud, X } from 'lucide-react';
import WebNewAdminLoginCard, { type WebNewSession } from '../components/WebNewAdminLoginCard';
import { AnimatePresence, motion } from 'motion/react';
import { useAppContext } from '../context/AppContext';
import ServerDataNotice from '../components/ServerDataNotice';
import DatePicker from '../components/ui/DatePicker';
import TimePicker from '../components/ui/TimePicker';
import { usePegawaiSearch } from '../hooks/usePegawaiSearch';
import { loadPegawaiSearchList } from '../lib/pegawaiData';
import { getTodayWIB } from '../lib/dateFormatter';
import { useBackButton } from '../hooks/useBackButton';
import { webnewApi, loadWebNewSession, saveWebNewSession, resolveWebnewLampiranUrl, isImageLampiran, buildWebnewFileProxyUrl } from '../lib/webnewApi';
import { normalizeWebNewList, buildWebNewListParams } from '../lib/webnewList';
import WebNewPagination from '../components/WebNewPagination';
import WebNewLampiranPreview from '../components/WebNewLampiranPreview';
import { loadOpdList, type OPD } from '../data/opd';

type Kegiatan = { id: string; nama: string };


function fileToDataUrl(file: File): Promise<string> { return new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result || '')); r.onerror = () => reject(new Error('Gagal membaca file lampiran')); r.readAsDataURL(file); }); }
function formatFileSize(bytes: number): string { if (bytes < 1024) return `${bytes} B`; if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`; return `${(bytes / (1024 * 1024)).toFixed(2)} MB`; }
function getExt(file: File): string { const n = (file.name || '').split('.').pop()?.toLowerCase() || ''; if (n) return n; if (file.type === 'image/jpeg') return 'jpg'; if (file.type === 'image/png') return 'png'; if (file.type === 'application/pdf') return 'pdf'; return 'bin'; }
function sanitizeName(name: string): string {
  const clean = String(name || 'Pegawai').trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '').replace(/_+/g, '_').replace(/^_+|_+$/g, '');
  return clean || 'Pegawai';
}
function makeLampiranFileName(file: File, pegawaiNama: string): string {
  const ext = getExt(file);
  const isPdf = ext === 'pdf' || (file.type || '').toLowerCase().includes('pdf');
  const prefix = isPdf ? 'PDF' : 'IMG';
  return `${prefix}${sanitizeName(pegawaiNama)}.${ext}`;
}
function makeNamedFile(file: File, pegawaiNama: string): File {
  const name = makeLampiranFileName(file, pegawaiNama);
  return new File([file], name, { type: file.type || 'application/octet-stream' });
}
async function uploadLampiranWebnew(sessionToken: string, basePath: string, file: File, pegawaiNama: string) {
  const named = makeNamedFile(file, pegawaiNama);
  const dataUrl = await fileToDataUrl(named);
  const resp = await webnewApi({ path: `${basePath}/upload-lampiran`, method: 'POST', token: sessionToken, fileBase64: dataUrl, fileName: named.name, fileContentType: named.type, fieldName: 'lampiran' });
  const d = resp?.data || resp || {};
  return {
    lampiran: d.lampiran || d.path || d.url || d.file || '',
    lampiranType: d.lampiranType || named.type || '',
    filename: d.filename || named.name,
    filesize: d.filesize || named.size,
    filetype: d.filetype || d.lampiranType || named.type || '',
  };
}

const MAX_FILE_SIZE_MB = 1;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf'];
const ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'pdf'];

export default function KehadiranKegiatan() {
  const { pegawai, userRole, tabPermissions } = useAppContext();
  const canSearchPegawai = userRole === 'admin' || tabPermissions.allowSearchKehadiranKegiatan || tabPermissions.allowSearchPegawai;

  const [pegawaiList, setPegawaiList] = useState<any[]>([]);
  const [session, setSession] = useState<WebNewSession | null>(() => loadWebNewSession());
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [captchaId, setCaptchaId] = useState('');
  const [captchaImg, setCaptchaImg] = useState('');
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [loadingCaptcha, setLoadingCaptcha] = useState(false);
  const [loadingLogin, setLoadingLogin] = useState(false);
  const [loginError, setLoginError] = useState('');

  // form
  const [tanggal, setTanggal] = useState(getTodayWIB());
  const [jam, setJam] = useState('07:30');
  const [keterangan, setKeterangan] = useState('');
  const [kegiatanList, setKegiatanList] = useState<Kegiatan[]>([]);
  const [loadingKegiatan, setLoadingKegiatan] = useState(false);
  const [kegiatanQuery, setKegiatanQuery] = useState('');
  const [selectedKegiatan, setSelectedKegiatan] = useState<Kegiatan | null>(null);
  const [showKegiatanDropdown, setShowKegiatanDropdown] = useState(false);
  const kegiatanRef = useRef<HTMLDivElement>(null);

  const [lampiranFile, setLampiranFile] = useState<File | null>(null);
  const [lampiranPreview, setLampiranPreview] = useState('');
  const [lampiranError, setLampiranError] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string; detail?: any } | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const [riwayat, setRiwayat] = useState<any[]>([]);
  const [loadingRiwayat, setLoadingRiwayat] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [riwayatError, setRiwayatError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [riwayatTanggal1, setRiwayatTanggal1] = useState(getTodayWIB());
  const [riwayatTanggal2, setRiwayatTanggal2] = useState(getTodayWIB());
  const [riwayatPage, setRiwayatPage] = useState(1);
  const [riwayatPageSize] = useState(20);
  const [riwayatTotal, setRiwayatTotal] = useState<number | null>(null);
  const [opdList, setOpdList] = useState<OPD[]>([]);
  const [riwayatKodeInstansi, setRiwayatKodeInstansi] = useState('');
  const [searchOpdRiwayat, setSearchOpdRiwayat] = useState('');
  const [showOpdRiwayatDropdown, setShowOpdRiwayatDropdown] = useState(false);
  const opdRiwayatRef = useRef<HTMLDivElement>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [existingLampiran, setExistingLampiran] = useState<{ lampiran: string; lampiranType?: string; filename?: string; filesize?: number | null; filetype?: string } | null>(null);

  const [previewLampiran, setPreviewLampiran] = useState<{ url: string; name: string; isImage: boolean } | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const createSnapshotRef = useRef<any>(null);

  useBackButton(() => { setIsConfirmOpen(false); return true; }, isConfirmOpen);

  useEffect(() => { let mounted = true; (async () => { try { const data = await loadPegawaiSearchList(); if (mounted) setPegawaiList(Array.isArray(data) ? data : []); } catch {} })(); return () => { mounted = false; }; }, []);

  const { selectedPegawai, setSelectedPegawai, searchPegawai, setSearchPegawai, showPegawaiDropdown, setShowPegawaiDropdown, pegawaiDropdownRef, filteredPegawai } = usePegawaiSearch(pegawaiList, { maxResults: 50 });

  useEffect(() => { if (!selectedPegawai && pegawai?.id) { setSelectedPegawai({ id: pegawai.id, nip: pegawai.nip, nama: pegawai.nama, kode_instansi: pegawai.kode_instansi, instansi: pegawai.instansi, unor: pegawai.unor, nama_instansi: pegawai.instansi }); } }, [pegawai, selectedPegawai, setSelectedPegawai]);

  useEffect(() => { const close = (e: MouseEvent) => { if (kegiatanRef.current && !kegiatanRef.current.contains(e.target as Node)) setShowKegiatanDropdown(false); }; document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close); }, []);
  useEffect(() => { loadOpdList().then(setOpdList).catch(() => {}); }, []);
  useEffect(() => { const ownKode = String(selectedPegawai?.kode_instansi || pegawai?.kode_instansi || session?.kodeInstansi || '').trim(); if (ownKode) setRiwayatKodeInstansi(prev => prev || ownKode); }, [selectedPegawai?.kode_instansi, pegawai?.kode_instansi, session?.kodeInstansi]);
  useEffect(() => { const close = (e: MouseEvent) => { if (opdRiwayatRef.current && !opdRiwayatRef.current.contains(e.target as Node)) setShowOpdRiwayatDropdown(false); }; document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close); }, []);

  const fetchCaptcha = async () => {
    setLoadingCaptcha(true); setLoginError(''); setCaptchaAnswer('');
    try {
      const cap = await webnewApi({ path: '/user/captcha', method: 'GET' }); const data = cap?.data || cap; const id = data?.captchaId || data?.id;
      if (!id) throw new Error('Captcha ID tidak ditemukan.');
      const img = await webnewApi({ path: `/user/captcha/image/${id}`, method: 'GET' }); if (!img?.base64) throw new Error('Gambar captcha gagal dimuat.');
      setCaptchaId(id); setCaptchaImg(`data:${img.contentType || 'image/png'};base64,${img.base64}`);
    } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); } setLoginError(e.message || 'Gagal memuat captcha.'); setCaptchaId(''); setCaptchaImg(''); } finally { setLoadingCaptcha(false); }
  };
  useEffect(() => { if (!session) fetchCaptcha(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const doLogin = async () => {
    if (!username.trim() || !password) { setLoginError('Username dan password wajib diisi.'); return; }
    if (!captchaId || !captchaAnswer.trim()) { setLoginError('Captcha wajib diisi.'); return; }
    setLoadingLogin(true); setLoginError('');
    try {
      const body = await webnewApi({ path: '/user/login', method: 'POST', payload: { username: username.trim(), password, captchaId, captchaAnswer: captchaAnswer.trim() } });
      const token = body?.token?.accessToken || body?.token?.token || body?.token || body?.accessToken || body?.data?.token?.accessToken || body?.data?.token;
      const user = body?.user || body?.data?.user || {};
      const finalToken = typeof token === 'string' ? token : (token?.accessToken || token?.token);
      if (!finalToken) throw new Error(body?.message || 'Login gagal: token tidak ditemukan.');
      const s: WebNewSession = { token: finalToken, username: user?.username || username.trim(), fullname: user?.fullname || user?.nama || username.trim(), roleName: user?.role?.name || 'Admin', kodeInstansi: user?.kodeInstansi || null };
      setSession(s); saveWebNewSession(s); setCaptchaAnswer(''); setLoginError('');
    } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); } setLoginError(e.message || 'Login gagal.'); fetchCaptcha(); } finally { setLoadingLogin(false); }
  };
  const doLogout = () => { setSession(null); saveWebNewSession(null); setUsername(''); setPassword(''); setCaptchaId(''); setCaptchaImg(''); setCaptchaAnswer(''); fetchCaptcha(); };

  const fetchKegiatan = async () => {
    if (!session?.token) return;
    setLoadingKegiatan(true);
    try {
      const resp = await webnewApi({ path: '/kegiatan', method: 'GET', params: { pageNumber: 1, pageSize: 500, limit: 500 }, token: session.token });
      const items = Array.isArray(resp?.data) ? resp.data : (resp?.data?.data || resp?.items || []);
      setKegiatanList((Array.isArray(items) ? items : []).map((x: any) => ({ id: String(x.id), nama: String(x.nama || x.name || '') })).filter((x: Kegiatan) => x.id && x.nama));
    } catch {
      // silent, user can retry by focusing
    } finally { setLoadingKegiatan(false); }
  };
  useEffect(() => { if (session?.token) fetchKegiatan(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [session?.token]);

  const filteredKegiatan = kegiatanList.filter(k => {
    const q = kegiatanQuery.trim().toLowerCase();
    if (!q) return true;
    return k.nama.toLowerCase().includes(q);
  }).slice(0, 20);

  const processFile = async (file: File) => {
    setLampiranError(''); const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_MIME.includes(file.type) && !ALLOWED_EXTENSIONS.includes(ext)) { setLampiranError('Format tidak didukung. Gunakan JPG, PNG, atau PDF.'); return; }
    if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) { setLampiranError(`Ukuran file maksimum ${MAX_FILE_SIZE_MB} MB.`); return; }
    setLampiranFile(file); setResult(null);
    try { setLampiranPreview(await fileToDataUrl(file)); } catch { setLampiranPreview(''); }
  };
  const removeFile = () => { setLampiranFile(null); setLampiranPreview(''); setLampiranError(''); if (fileInputRef.current) fileInputRef.current.value = ''; };
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; if (file) processFile(file); event.target.value = ''; };
  const handleFileDrop = (event: React.DragEvent<HTMLDivElement>) => { event.preventDefault(); setIsDraggingFile(false); const file = event.dataTransfer.files?.[0]; if (file) processFile(file); };

  const validationError = !session?.token ? 'Login web admin dulu (username/password + captcha).'
    : !selectedPegawai?.id ? 'Pegawai wajib dipilih.'
    : !selectedKegiatan?.id ? 'Kegiatan wajib dipilih.'
    : !tanggal || !jam ? 'Tanggal/jam wajib diisi.'
    : (!lampiranFile && !(editingId && existingLampiran?.lampiran)) ? 'Lampiran wajib diunggah.' : '';

  const submit = async () => {
    setIsConfirmOpen(false); setResult(null); setSubmitting(true);
    try {
      // Upload lampiran dulu (sama seperti web-new asli), nama file dinormalisasi. Saat edit, lampiran lama bisa dipertahankan.
      let up = existingLampiran && editingId && !lampiranFile ? { ...existingLampiran } : null;
      if (lampiranFile) {
        up = await uploadLampiranWebnew(session!.token, '/absensi/kehadiran-kegiatan', lampiranFile, String((selectedPegawai || pegawai)?.nama || 'Pegawai'));
      }
      if (!up?.lampiran) throw new Error('Upload lampiran gagal: respons server tidak valid.');
      const payload: any = {
        idPegawai: String(selectedPegawai.id),
        idKegiatan: String(selectedKegiatan!.id),
        tanggal: `${tanggal} ${jam.length === 5 ? jam + ':00' : jam}`,
        keterangan: keterangan.trim() || null,
        lampiran: up.lampiran,
        lampiranType: up.lampiranType || null,
        filename: up.filename || null,
        filesize: up.filesize || null,
        filetype: up.filetype || null,
      };
      const resp = await webnewApi({ path: editingId ? `/absensi/kehadiran-kegiatan/${editingId}` : '/absensi/kehadiran-kegiatan', method: editingId ? 'PUT' : 'POST', payload, token: session!.token });
      if (resp?.success === false) throw new Error(resp?.message || resp?.error || (editingId ? 'Gagal memperbarui kehadiran kegiatan.' : 'Gagal menyimpan kehadiran kegiatan.'));
      setResult({ ok: true, message: resp?.message || (editingId ? 'Kehadiran kegiatan berhasil diperbarui.' : 'Kehadiran kegiatan berhasil disimpan.'), detail: resp?.data || resp });
      if (editingId) { const snap = createSnapshotRef.current; if (snap) { setSelectedKegiatan(snap.selectedKegiatan); setTanggal(snap.tanggal); setJam(snap.jam); setKeterangan(snap.keterangan); setLampiranFile(snap.lampiranFile); setLampiranPreview(snap.lampiranPreview); setLampiranError(snap.lampiranError); createSnapshotRef.current = null; } setEditingId(null); setExistingLampiran(null); setIsEditModalOpen(false); }
    } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); }
      const msg = e.message || 'Gagal menyimpan kehadiran kegiatan.';
      setResult({ ok: false, message: /unauthorized|token|401|403/i.test(msg) ? `${msg} (sesi login mungkin habis, silakan login ulang)` : msg });
    } finally { setSubmitting(false); }
  };

  const fetchRiwayat = async (targetPage = 1) => {
    if (!session?.token) { setRiwayatError('Login web admin dulu untuk melihat riwayat.'); return; }
    setLoadingRiwayat(true); setRiwayatError('');
    try {
      const kode = (riwayatKodeInstansi || selectedPegawai?.kode_instansi || pegawai?.kode_instansi || '').trim();
      const params = buildWebNewListParams({ page: targetPage, pageSize: riwayatPageSize, sortBy: 'createdAt', sortType: 'desc', search: '', tanggal1: riwayatTanggal1, tanggal2: riwayatTanggal2, kodeInstansi: kode });
      const resp = await webnewApi({ path: '/absensi/kehadiran-kegiatan', method: 'GET', params, token: session.token });
      const list = normalizeWebNewList(resp);
      setRiwayat(list.items);
      setRiwayatTotal(list.total);
      setRiwayatPage(list.page || targetPage);
    } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); } setRiwayatError(e.message || 'Gagal memuat riwayat.'); }
    finally { setLoadingRiwayat(false); }
  };

  const startEditRiwayat = (item: any) => {
    createSnapshotRef.current = { selectedKegiatan, tanggal, jam, keterangan, lampiranFile, lampiranPreview, lampiranError };
    setEditingId(String(item.id)); setResult(null); setRiwayatError('');
    const tgl = String(item.tanggal || '');
    const parts = tgl.replace('T',' ').replace('Z','').split(' ');
    if (parts[0]) setTanggal(parts[0].slice(0,10));
    if (parts[1]) setJam(parts[1].slice(0,5));
    setKeterangan(String(item.keterangan || ''));
    if (item.idKegiatan && item.namaKegiatan) setSelectedKegiatan({ id: String(item.idKegiatan), nama: String(item.namaKegiatan) });
    const lamp = item.lampiran || item.lampiranUrl || item.fileLampiran || '';
    setExistingLampiran(lamp ? { lampiran: String(lamp), lampiranType: item.lampiranType || item.filetype || '', filename: item.filename || '', filesize: item.filesize ?? null, filetype: item.filetype || item.lampiranType || '' } : null);
    removeFile();
    setIsEditModalOpen(true);
  };
  const cancelEdit = () => {
    const snap = createSnapshotRef.current;
    if (snap) { setSelectedKegiatan(snap.selectedKegiatan); setTanggal(snap.tanggal); setJam(snap.jam); setKeterangan(snap.keterangan); setLampiranFile(snap.lampiranFile); setLampiranPreview(snap.lampiranPreview); setLampiranError(snap.lampiranError); createSnapshotRef.current = null; }
    setEditingId(null); setExistingLampiran(null); setIsEditModalOpen(false); setResult(null);
  };

  const deleteRiwayat = async (id: string) => {
    if (!session?.token) return;
    setDeletingId(id);
    try {
      const resp = await webnewApi({ path: `/absensi/kehadiran-kegiatan/${id}`, method: 'DELETE', token: session.token });
      if (resp?.success === false) throw new Error(resp?.message || resp?.error || 'Gagal menghapus.');
      setRiwayat(prev => prev.filter((x: any) => x.id !== id));
      setConfirmDeleteId(null);
    } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); } setRiwayatError(e.message || 'Gagal menghapus.'); }
    finally { setDeletingId(null); }
  };

  if (!pegawai) {
    return <ServerDataNotice message="Menu Kehadiran Kegiatan membutuhkan data pegawai dari server. Buka Beranda agar sesi server termuat, lalu coba buka menu ini lagi." />;
  }

  const activePegawai = selectedPegawai || pegawai;

  return (
    <div className="w-full mx-auto bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700 relative z-20">
      <div className="w-full space-y-5">
        {canSearchPegawai ? (
          <div className="p-4 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-200/60 dark:border-slate-700/50 relative z-30">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Pengajuan Untuk</p>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{selectedPegawai ? selectedPegawai.nama : pegawai.nama}</p>
                <p className="text-xs text-slate-500">NIP: {selectedPegawai ? selectedPegawai.nip : pegawai.nip}</p>
              </div>
              <div className="relative w-full md:w-80" ref={pegawaiDropdownRef}>
                <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                <input value={searchPegawai} onChange={event => { setSearchPegawai(event.target.value); setShowPegawaiDropdown(true); }} onFocus={() => setShowPegawaiDropdown(true)} placeholder="Cari nama, NIP, atau jabatan..." className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-14 py-2 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:border-sky-500 shadow-sm" />
                {selectedPegawai && <button type="button" onClick={() => { setSelectedPegawai(null); setSearchPegawai(''); }} className="absolute right-3 top-2 text-[10px] font-bold text-rose-500">Reset</button>}
                {showPegawaiDropdown && searchPegawai.trim() && (
                  <div className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50">
                    {filteredPegawai.length === 0 ? <div className="p-3 text-center text-slate-400 text-xs">Pegawai tidak ditemukan.</div> : filteredPegawai.slice(0, 10).map((item: any) => (
                      <button key={item.id} type="button" onClick={() => { setSelectedPegawai(item); setSearchPegawai(''); setShowPegawaiDropdown(false); setResult(null); }} className="w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">
                        <span className="block text-xs font-bold text-slate-800 dark:text-slate-100">{item.nama}</span>
                        <span className="block text-[10px] text-slate-400 mt-0.5">NIP: {item.nip || '-'}{(item.jabatan || item.nama_jabatan) ? ` • ${item.jabatan || item.nama_jabatan}` : ''}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-200/60 dark:border-blue-700/50">
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{pegawai.nama}</p>
            <p className="text-xs text-slate-500">{pegawai.nip}</p>
          </div>
        )}

        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            <div className="p-4 rounded-2xl border border-sky-200 bg-sky-50 dark:bg-sky-900/10 dark:border-sky-800/40 text-xs text-sky-800 dark:text-sky-300 space-y-1.5 h-full">
              <div className="font-bold">Panduan</div>
              <div>• Pilih <b>pegawai</b> dan <b>kegiatan</b>, lalu isi tanggal/jam kehadiran.</div>
              <div>• Lampiran wajib diunggah (JPG/PNG/PDF, maks 1 MB).</div>
              <div>• Data dikirim ke web admin presensi (Kehadiran Kegiatan).</div>
            </div>

            <WebNewAdminLoginCard
              session={session}
              username={username}
              password={password}
              captchaAnswer={captchaAnswer}
              captchaImg={captchaImg}
              loadingCaptcha={loadingCaptcha}
              loadingLogin={loadingLogin}
              loginError={loginError}
              onUsernameChange={setUsername}
              onPasswordChange={setPassword}
              onCaptchaAnswerChange={setCaptchaAnswer}
              onRefreshCaptcha={fetchCaptcha}
              onLogin={doLogin}
              onLogout={doLogout}
            />
          </div>

          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <DatePicker label="Tanggal *" value={tanggal} onChange={setTanggal} />
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Jam <span className="text-red-500">*</span></label>
                <TimePicker value={jam} onChange={setJam} placeholder="Pilih jam" minuteStep={1} />
              </div>
            </div>

            <div className="relative" ref={kegiatanRef}>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Kegiatan <span className="text-red-500">*</span></label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                <input
                  value={selectedKegiatan ? selectedKegiatan.nama : kegiatanQuery}
                  onChange={(e) => { setKegiatanQuery(e.target.value); setSelectedKegiatan(null); setShowKegiatanDropdown(true); }}
                  onFocus={() => { setShowKegiatanDropdown(true); if (session?.token && kegiatanList.length === 0) fetchKegiatan(); }}
                  placeholder="Cari kegiatan..."
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl pl-9 pr-10 py-2.5 text-sm font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                />
                {(selectedKegiatan || kegiatanQuery) && <button type="button" onClick={() => { setSelectedKegiatan(null); setKegiatanQuery(''); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500"><X className="w-4 h-4" /></button>}
              </div>
              {showKegiatanDropdown && !selectedKegiatan && (
                <div className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50">
                  {loadingKegiatan ? <div className="p-3 text-center text-slate-400 text-xs flex items-center justify-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Memuat kegiatan...</div>
                  : filteredKegiatan.length === 0 ? <div className="p-3 text-center text-slate-400 text-xs">Kegiatan tidak ditemukan.</div>
                  : filteredKegiatan.map(k => (
                    <button key={k.id} type="button" onClick={() => { setSelectedKegiatan(k); setKegiatanQuery(''); setShowKegiatanDropdown(false); }} className="w-full text-left px-3 py-2.5 hover:bg-sky-50 dark:hover:bg-sky-900/20 transition-colors border-b border-slate-100 dark:border-slate-700/50 last:border-0">
                      <span className="block text-xs font-bold text-slate-800 dark:text-slate-100">{k.nama}</span>
                    </button>
                  ))}
                </div>
              )}
              {selectedKegiatan && <p className="text-[11px] text-emerald-600 mt-1.5 font-medium">Kegiatan dipilih: {selectedKegiatan.nama}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Keterangan</label>
              <textarea rows={3} value={keterangan} onChange={(e) => setKeterangan(e.target.value)} className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-4 py-3 text-sm font-semibold resize-none focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 text-slate-900 dark:text-white" placeholder="Tuliskan keterangan kehadiran, mis. nama acara atau lokasi..." />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Lampiran / Bukti <span className="text-red-500">*</span></label>
              {lampiranFile ? (
                <div className="flex items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50/70 p-3 dark:border-sky-900/50 dark:bg-sky-950/20">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-sky-600 shadow-sm dark:bg-slate-800 dark:text-sky-400 overflow-hidden">
                    {lampiranPreview && lampiranFile.type.startsWith('image/') ? <img src={lampiranPreview} alt="" className="w-full h-full object-cover" /> : <FileText className="h-5 w-5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">{lampiranFile.name}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{formatFileSize(lampiranFile.size)} · Siap dilampirkan</p>
                  </div>
                  <button type="button" onClick={removeFile} aria-label="Hapus lampiran" className="rounded-lg p-2 text-rose-500 transition-colors hover:bg-rose-100 dark:hover:bg-rose-950/40"><X className="h-4 w-4" /></button>
                </div>
              ) : (
                <div role="button" tabIndex={0} onClick={() => fileInputRef.current?.click()} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') fileInputRef.current?.click(); }} onDragEnter={e => { e.preventDefault(); setIsDraggingFile(true); }} onDragOver={e => { e.preventDefault(); setIsDraggingFile(true); }} onDragLeave={e => { e.preventDefault(); if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsDraggingFile(false); }} onDrop={handleFileDrop} className={`group cursor-pointer rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-all ${isDraggingFile ? 'border-sky-500 bg-sky-50 dark:border-sky-400 dark:bg-sky-950/30' : 'border-slate-300 bg-slate-50/70 hover:border-sky-400 hover:bg-sky-50/60 dark:border-slate-600 dark:bg-slate-900/40 dark:hover:border-sky-500 dark:hover:bg-sky-950/20'}`}>
                  <div className={`mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full transition-colors ${isDraggingFile ? 'bg-sky-600 text-white' : 'bg-sky-100 text-sky-600 group-hover:bg-sky-600 group-hover:text-white dark:bg-sky-950/60 dark:text-sky-400'}`}><UploadCloud className="h-5 w-5" /></div>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Tarik dan lepas file di sini</p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">atau klik untuk memilih dari perangkat</p>
                  <p className="mt-3 text-[10px] font-medium text-slate-400 dark:text-slate-500">JPG, PNG, atau PDF · Maksimal {MAX_FILE_SIZE_MB} MB</p>
                </div>
              )}
              <input ref={fileInputRef} type="file" accept=".jpg,.jpeg,.png,.pdf" onChange={handleFileChange} className="hidden" />
              {lampiranError && <p className="mt-2 text-xs font-medium text-red-500">{lampiranError}</p>}
            </div>
            {result && (
              <div className={`p-4 rounded-xl border text-sm ${result.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-900/20 dark:border-emerald-800 dark:text-emerald-300' : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-900/20 dark:border-rose-800 dark:text-rose-300'}`}>
                <div className="flex items-start gap-2">{result.ok ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />}<div className="min-w-0"><div className="font-semibold">{result.message}</div>{result.ok && result.detail?.id && <div className="mt-1.5 text-xs opacity-90 break-all">ID: {result.detail.id}</div>}</div></div>
              </div>
            )}

            <button type="button" disabled={submitting} onClick={() => { if (validationError) { setResult({ ok: false, message: validationError }); return; } setResult(null); setIsConfirmOpen(true); }} className="w-full bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 shadow-sm transition-colors">
              {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
              {submitting ? 'Mengirim...' : 'Simpan Kehadiran Kegiatan'}
            </button>
          </div>
        </div>
      </div>

      <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-700">
        <div className="flex flex-col gap-3 mb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div><h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Riwayat Kehadiran Kegiatan</h3><p className="text-[11px] text-slate-500 mt-0.5">Tarik data kehadiran kegiatan dari web admin berdasarkan rentang tanggal, lalu bisa hapus.</p></div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[180px_180px_minmax(0,1fr)_auto] gap-3 items-end">
            <div><DatePicker label="Dari Tanggal" value={riwayatTanggal1} onChange={setRiwayatTanggal1} /></div>
            <div><DatePicker label="Sampai Tanggal" value={riwayatTanggal2} onChange={setRiwayatTanggal2} /></div>
            <div className="relative min-w-0" ref={opdRiwayatRef}>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Instansi</label>
              {canSearchPegawai ? (
                <>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                    <input value={(() => { const found = opdList.find(o => o.kode === riwayatKodeInstansi); return showOpdRiwayatDropdown ? searchOpdRiwayat : (found ? found.nama : (riwayatKodeInstansi || '')); })()} onChange={(e) => { setSearchOpdRiwayat(e.target.value); setShowOpdRiwayatDropdown(true); }} onFocus={() => { setShowOpdRiwayatDropdown(true); setSearchOpdRiwayat(''); }} placeholder="Cari/pilih instansi..." className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl pl-9 pr-10 py-2.5 text-sm font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500" />
                    {riwayatKodeInstansi && <button type="button" onClick={() => { setRiwayatKodeInstansi(''); setSearchOpdRiwayat(''); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500"><X className="w-4 h-4" /></button>}
                  </div>
                  {showOpdRiwayatDropdown && (
                    <div className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50">
                      {(() => { const q = searchOpdRiwayat.trim().toLowerCase(); const filtered = opdList.filter(o => !q || o.nama.toLowerCase().includes(q) || o.kode.toLowerCase().includes(q)).slice(0, 30); return filtered.length === 0 ? <div className="p-3 text-center text-slate-400 text-xs">Instansi tidak ditemukan.</div> : filtered.map(opd => (<button key={opd.kode} type="button" onClick={() => { setRiwayatKodeInstansi(opd.kode); setSearchOpdRiwayat(''); setShowOpdRiwayatDropdown(false); }} className={`w-full text-left px-3 py-2.5 hover:bg-sky-50 dark:hover:bg-sky-900/20 transition-colors border-b border-slate-100 dark:border-slate-700/50 last:border-0 ${riwayatKodeInstansi === opd.kode ? 'bg-sky-50 dark:bg-sky-900/20' : ''}`}><span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">{opd.nama}</span><span className="block text-[10px] text-slate-400 mt-0.5">{opd.kode}</span></button>)); })()}
                    </div>
                  )}
                </>
              ) : (
                <div className="w-full px-3.5 py-2.5 bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">{(() => { const found = opdList.find(o => o.kode === riwayatKodeInstansi); return found ? found.nama : (riwayatKodeInstansi || (pegawai?.nama_instansi || pegawai?.instansi || 'Instansi akun sendiri')); })()}</div>
              )}
            </div>
            <button type="button" onClick={() => fetchRiwayat(1)} disabled={loadingRiwayat} className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 transition-colors h-11">{loadingRiwayat ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}{loadingRiwayat ? 'Memuat...' : 'Tarik Riwayat'}</button>
          </div>
        </div>
        {riwayatError && <div className="mb-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">{riwayatError}</div>}
        <div className="space-y-2">
          {riwayat.length === 0 && !loadingRiwayat ? <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-sm text-slate-500 text-center">Belum ada data. Klik "Tarik Riwayat".</div> : riwayat.map((item: any) => {
            const lampiranUrl = resolveWebnewLampiranUrl(item.lampiran || item.lampiranUrl || item.fileLampiran);
            return (
            <div key={item.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">{item.namaPegawai || item.nama || '-'} <span className="text-slate-400 font-normal">({item.nip || '-'})</span></div>
                <div className="text-[11px] text-slate-500 mt-0.5">{String(item.tanggal || '').replace('T', ' ').replace('Z', '')} • {item.namaKegiatan || item.kegiatan?.nama || item.idKegiatan || '-'}</div>
                {item.keterangan && <div className="text-[11px] text-slate-500 mt-0.5 truncate">{item.keterangan}</div>}
                {lampiranUrl && (
                  <button type="button" onClick={() => setPreviewLampiran({ url: buildWebnewFileProxyUrl(lampiranUrl, session?.token), name: String(item.filename || item.namaPegawai || item.nama || 'Lampiran'), isImage: isImageLampiran(item) })} className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300">
                    <FileText className="w-3.5 h-3.5" /> Lihat Lampiran
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {confirmDeleteId === item.id ? (
                  <><button type="button" onClick={() => deleteRiwayat(item.id)} disabled={deletingId === item.id} className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-60">{deletingId === item.id ? 'Menghapus...' : 'Ya, Hapus'}</button><button type="button" onClick={() => setConfirmDeleteId(null)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200">Batal</button></>
                ) : (
                  <>
                    <button type="button" onClick={() => startEditRiwayat(item)} className="px-3 py-2 rounded-lg border border-sky-200 text-sky-700 hover:bg-sky-50 dark:border-sky-800 dark:text-sky-300 dark:hover:bg-sky-900/20 text-xs font-semibold transition-colors">Edit</button>
                    <button type="button" onClick={() => setConfirmDeleteId(item.id)} className="px-3 py-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:hover:bg-rose-900/20 text-xs font-semibold transition-colors">Hapus</button>
                  </>
                )}
              </div>
            </div>
          );})}
        </div>
        {riwayat.length > 0 && (
          <WebNewPagination page={riwayatPage} pageSize={riwayatPageSize} total={riwayatTotal} itemCount={riwayat.length} loading={loadingRiwayat} onPageChange={(p) => fetchRiwayat(p)} />
        )}
      </div>


      <AnimatePresence>
        {isEditModalOpen && editingId && (
          <div className="modal-layer fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-slate-950/50 backdrop-blur-[3px]" onClick={cancelEdit} />
            <motion.div initial={{ opacity: 0, scale: 0.97, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97, y: 8 }} className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-hidden rounded-2xl border border-[var(--app-border)] bg-[var(--app-card)] shadow-[0_18px_44px_-14px_rgba(3,55,102,0.4)] flex flex-col">
              <div className="flex items-center justify-between border-b border-[var(--app-border)] px-4 py-3 shrink-0">
                <div><span className="text-[13px] font-bold text-[var(--app-fg)]">Edit Kehadiran Kegiatan</span><p className="text-[11px] text-slate-500 mt-0.5">Perbarui data kehadiran kegiatan.</p></div>
                <button type="button" aria-label="Tutup" onClick={cancelEdit} className="grid size-8 place-items-center rounded-lg text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)]"><X className="w-4 h-4" /></button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Kegiatan <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                    <input value={kegiatanQuery} onChange={(e) => { setKegiatanQuery(e.target.value); setShowKegiatanDropdown(true); }} onFocus={() => setShowKegiatanDropdown(true)} placeholder={selectedKegiatan?.nama || 'Cari kegiatan...'} className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl pl-9 pr-10 py-2.5 text-sm font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500" />
                    {selectedKegiatan && <button type="button" onClick={() => { setSelectedKegiatan(null); setKegiatanQuery(''); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500"><X className="w-4 h-4" /></button>}
                    {showKegiatanDropdown && (
                      <div className="absolute left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50">
                        {kegiatanList.filter((k: any) => { const q = kegiatanQuery.trim().toLowerCase(); if (!q) return true; return String(k.nama || '').toLowerCase().includes(q); }).slice(0, 20).map((k: any) => (
                          <button key={k.id} type="button" onClick={() => { setSelectedKegiatan(k); setKegiatanQuery(''); setShowKegiatanDropdown(false); }} className="w-full text-left px-3 py-2.5 hover:bg-sky-50 dark:hover:bg-sky-900/20 transition-colors border-b border-slate-100 dark:border-slate-700/50 last:border-0">
                            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">{k.nama}</span>
                          </button>
                        ))}
                        {kegiatanList.length === 0 && <div className="p-3 text-center text-slate-400 text-xs">Tidak ada kegiatan.</div>}
                      </div>
                    )}
                  </div>
                  {selectedKegiatan && <p className="mt-1.5 text-[11px] text-slate-500">Terpilih: <span className="font-semibold text-slate-700 dark:text-slate-200">{selectedKegiatan.nama}</span></p>}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <DatePicker label="Tanggal *" value={tanggal} onChange={setTanggal} />
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Jam <span className="text-red-500">*</span></label>
                    <TimePicker value={jam} onChange={setJam} placeholder="Pilih jam" minuteStep={1} />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Keterangan</label>
                  <textarea rows={3} value={keterangan} onChange={(e) => setKeterangan(e.target.value)} className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-4 py-3 text-sm font-semibold resize-none focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 text-slate-900 dark:text-white" placeholder="Keterangan (opsional)..." />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Lampiran <span className="text-red-500">*</span></label>
                  {!lampiranFile && existingLampiran?.lampiran && (() => { const url = resolveWebnewLampiranUrl(existingLampiran.lampiran); return url ? <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2"><span className="text-[11px] text-slate-600 dark:text-slate-300 truncate">Lampiran lama tersedia (tetap dipakai jika tidak ganti file).</span><button type="button" onClick={() => setPreviewLampiran({ url: buildWebnewFileProxyUrl(url, session?.token), name: existingLampiran.filename || 'Lampiran lama', isImage: isImageLampiran(existingLampiran) })} className="text-[11px] font-semibold text-sky-600 hover:text-sky-700 shrink-0">Lihat</button></div> : null; })()}
                  {lampiranFile ? (
                    <div className="flex items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50/70 p-3 dark:border-sky-900/50 dark:bg-sky-950/20"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-sky-600 shadow-sm dark:bg-slate-800 dark:text-sky-400 overflow-hidden">{lampiranPreview && lampiranFile.type.startsWith('image/') ? <img src={lampiranPreview} alt="" className="w-full h-full object-cover" /> : <FileText className="h-5 w-5" />}</div><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">{lampiranFile.name}</p><p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{formatFileSize(lampiranFile.size)} · Siap dilampirkan</p></div><button type="button" onClick={removeFile} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800"><X className="h-4 w-4" /></button></div>
                  ) : (
                    <div role="button" tabIndex={0} onClick={() => fileInputRef.current?.click()} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInputRef.current?.click(); } }} onDragOver={(e) => { e.preventDefault(); setIsDraggingFile(true); }} onDragLeave={(e) => { e.preventDefault(); setIsDraggingFile(false); }} onDrop={handleFileDrop} className={`cursor-pointer rounded-2xl border border-dashed px-4 py-6 text-center transition-all ${isDraggingFile ? 'border-sky-400 bg-sky-50/80 dark:border-sky-500 dark:bg-sky-950/20' : 'border-slate-300 bg-slate-50/80 hover:border-sky-300 hover:bg-sky-50/50 dark:border-slate-600 dark:bg-slate-900/40 dark:hover:border-sky-700 dark:hover:bg-sky-950/10'}`}><div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-sky-600 shadow-sm dark:bg-slate-800 dark:text-sky-400"><UploadCloud className="h-5 w-5" /></div><p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-100">Tarik dan lepas file di sini</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">atau klik untuk memilih dari perangkat</p><p className="mt-3 text-[11px] font-medium text-slate-400 dark:text-slate-500">JPG, PNG, atau PDF · Maksimal 1 MB</p></div>
                  )}
                  <input ref={fileInputRef} type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" className="hidden" onChange={handleFileChange} />
                  {lampiranError && <p className="mt-2 text-xs font-medium text-rose-600">{lampiranError}</p>}
                </div>
                {result && !result.ok && <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-medium">{result.message}</div>}
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-[var(--app-border)] bg-slate-50/60 px-4 py-3 dark:bg-slate-900/20 shrink-0">
                <button type="button" onClick={cancelEdit} className="h-10 rounded-lg border border-[var(--app-border)] bg-[var(--app-card)] text-xs font-semibold text-[var(--app-fg)] transition-colors hover:bg-[var(--app-accent)]">Batal</button>
                <button type="button" disabled={submitting} onClick={() => { if (validationError) { setResult({ ok: false, message: validationError }); return; } void submit(); }} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-xs font-semibold text-white transition-all">{submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}{submitting ? 'Menyimpan...' : 'Simpan Perubahan'}</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      <WebNewLampiranPreview item={previewLampiran} onClose={() => setPreviewLampiran(null)} />

      <AnimatePresence>
        {isConfirmOpen && (
          <div className="modal-layer fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-slate-950/50 backdrop-blur-[3px]" onClick={() => setIsConfirmOpen(false)} />
            <motion.div initial={{ opacity: 0, scale: 0.97, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97, y: 8 }} className="relative z-10 w-full max-w-sm overflow-hidden rounded-2xl border border-[var(--app-border)] bg-[var(--app-card)] shadow-[0_18px_44px_-14px_rgba(3,55,102,0.4)]">
              <div className="flex items-center justify-between border-b border-[var(--app-border)] px-4 py-3">
                <span className="text-[13px] font-bold text-[var(--app-fg)]">Konfirmasi Kehadiran Kegiatan</span>
                <button type="button" aria-label="Tutup" onClick={() => setIsConfirmOpen(false)} className="grid size-7 place-items-center rounded-lg text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)]"><X className="w-3.5 h-3.5" /></button>
              </div>
              <div className="space-y-1 px-4 py-3.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <p className="font-semibold text-[var(--app-fg)]">{activePegawai?.nama} ({activePegawai?.nip})</p>
                <p>{tanggal} {jam} • {selectedKegiatan?.nama}</p>
                {keterangan && <p className="text-[11px] text-slate-500 dark:text-slate-400">{keterangan}</p>}
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-[var(--app-border)] bg-slate-50/60 px-4 py-3 dark:bg-slate-900/20">
                <button type="button" onClick={() => setIsConfirmOpen(false)} className="h-9 rounded-lg border border-[var(--app-border)] bg-[var(--app-card)] text-xs font-semibold text-[var(--app-fg)] transition-colors hover:bg-[var(--app-accent)]">Batal</button>
                <button type="button" onClick={submit} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-xs font-semibold text-white transition-all"><Check className="w-3.5 h-3.5" /> Ya, Simpan</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
