import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, CheckCircle2, FileText, Loader2, RefreshCw, Search, Send, UploadCloud, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAppContext } from '../context/AppContext';
import ServerDataNotice from '../components/ServerDataNotice';
import DatePicker from '../components/ui/DatePicker';
import Select from '../components/ui/Select';
import { usePegawaiSearch } from '../hooks/usePegawaiSearch';
import { loadPegawaiSearchList } from '../lib/pegawaiData';
import { getTodayWIB } from '../lib/dateFormatter';
import { useBackButton } from '../hooks/useBackButton';
import { webnewApi, loadWebNewSession, saveWebNewSession, resolveWebnewLampiranUrl, isImageLampiran, buildWebnewFileProxyUrl } from '../lib/webnewApi';
import WebNewAdminLoginCard from '../components/WebNewAdminLoginCard';
import { normalizeWebNewList, buildWebNewListParams } from '../lib/webnewList';
import { loadOpdList, type OPD } from '../data/opd';
import WebNewPagination from '../components/WebNewPagination';
import WebNewLampiranPreview from '../components/WebNewLampiranPreview';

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
  return { lampiran: d.lampiran || d.path || d.url || d.file || '', lampiranType: d.lampiranType || named.type || '', filename: d.filename || named.name, filesize: d.filesize || named.size, filetype: d.filetype || d.lampiranType || named.type || '' };
}
const MAX_FILE_SIZE_MB = 2;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf'];
const ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'pdf'];

export default function IzinPenugasanAdmin() {
  const { pegawai, userRole, tabPermissions } = useAppContext();
  const canSearchPegawai = userRole === 'admin' || tabPermissions.allowSearchIzinPenugasanAdmin || tabPermissions.allowSearchPegawai;
  const [pegawaiList, setPegawaiList] = useState<any[]>([]);
  const [session, setSession] = useState(() => loadWebNewSession());
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [captchaId, setCaptchaId] = useState(''); const [captchaImg, setCaptchaImg] = useState(''); const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [loadingCaptcha, setLoadingCaptcha] = useState(false); const [loadingLogin, setLoadingLogin] = useState(false); const [loginError, setLoginError] = useState('');

  const [jenisOptions, setJenisOptions] = useState<{value:string;label:string}[]>([]);
  const [loadingJenis, setLoadingJenis] = useState(false);
  const [selectedJenis, setSelectedJenis] = useState('');
  const [tglMulai, setTglMulai] = useState(getTodayWIB());
  const [tglSelesai, setTglSelesai] = useState(getTodayWIB());
  const [noSurat, setNoSurat] = useState('');
  const [tglSurat, setTglSurat] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [lampiranFile, setLampiranFile] = useState<File | null>(null);
  const [lampiranPreview, setLampiranPreview] = useState('');
  const [lampiranError, setLampiranError] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ok:boolean;message:string;detail?:any}|null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [riwayat, setRiwayat] = useState<any[]>([]);
  const [loadingRiwayat, setLoadingRiwayat] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [riwayatError, setRiwayatError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [existingLampiran, setExistingLampiran] = useState<{ lampiran: string; lampiranType?: string; filename?: string; filesize?: number | null; filetype?: string } | null>(null);
  const [riwayatTanggal1, setRiwayatTanggal1] = useState(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`; });
  const [riwayatTanggal2, setRiwayatTanggal2] = useState(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; });
  const [riwayatPage, setRiwayatPage] = useState(1);
  const [riwayatPageSize] = useState(20);
  const [riwayatTotal, setRiwayatTotal] = useState<number | null>(null);
  const [opdList, setOpdList] = useState<OPD[]>([]);
  const [riwayatKodeInstansi, setRiwayatKodeInstansi] = useState('');
  const [searchOpdRiwayat, setSearchOpdRiwayat] = useState('');
  const [showOpdRiwayatDropdown, setShowOpdRiwayatDropdown] = useState(false);
  const opdRiwayatRef = useRef<HTMLDivElement>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [confirmApproveId, setConfirmApproveId] = useState<string | null>(null);
  const [approvingAll, setApprovingAll] = useState(false);
  const [confirmApproveAll, setConfirmApproveAll] = useState(false);
  const [previewLampiran, setPreviewLampiran] = useState<{ url: string; name: string; isImage: boolean } | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const createSnapshotRef = useRef<any>(null);
  const [jenisError, setJenisError] = useState('');
  const [editingPegawaiLabel, setEditingPegawaiLabel] = useState('');
  useBackButton(() => { setIsConfirmOpen(false); return true; }, isConfirmOpen);

  useEffect(() => { let mounted = true; (async () => { try { const data = await loadPegawaiSearchList(); if (mounted) setPegawaiList(Array.isArray(data) ? data : []); } catch {} })(); return () => { mounted = false; }; }, []);
  const { selectedPegawai, setSelectedPegawai, searchPegawai, setSearchPegawai, showPegawaiDropdown, setShowPegawaiDropdown, pegawaiDropdownRef, filteredPegawai } = usePegawaiSearch(pegawaiList, { maxResults: 50 });
  useEffect(() => { if (!selectedPegawai && pegawai?.id) { setSelectedPegawai({ id: pegawai.id, nip: pegawai.nip, nama: pegawai.nama, kode_instansi: pegawai.kode_instansi, instansi: pegawai.instansi || pegawai.nama_instansi, unor: pegawai.unor, nama_instansi: pegawai.nama_instansi }); } }, [pegawai, selectedPegawai, setSelectedPegawai]);

  useEffect(() => { loadOpdList().then(setOpdList).catch(() => {}); }, []);
  useEffect(() => { const ownKode = String(selectedPegawai?.kode_instansi || pegawai?.kode_instansi || session?.kodeInstansi || '').trim(); if (ownKode) setRiwayatKodeInstansi(prev => prev || ownKode); }, [selectedPegawai?.kode_instansi, pegawai?.kode_instansi, session?.kodeInstansi]);
  useEffect(() => { const close = (e: MouseEvent) => { if (opdRiwayatRef.current && !opdRiwayatRef.current.contains(e.target as Node)) setShowOpdRiwayatDropdown(false); }; document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close); }, []);

  const fetchCaptcha = async () => { setLoadingCaptcha(true); setLoginError(''); setCaptchaAnswer(''); try { const cap = await webnewApi({ path: '/user/captcha', method: 'GET' }); const data = cap?.data || cap; const id = data?.captchaId || data?.id; if (!id) throw new Error('Captcha ID tidak ditemukan.'); const img = await webnewApi({ path: `/user/captcha/image/${id}`, method: 'GET' }); if (!img?.base64) throw new Error('Gambar captcha gagal dimuat.'); setCaptchaId(id); setCaptchaImg(`data:${img.contentType || 'image/png'};base64,${img.base64}`); } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); } setLoginError(e?.message || 'Gagal memuat captcha. Periksa koneksi internet/sinyal.'); setCaptchaId(''); setCaptchaImg(''); } finally { setLoadingCaptcha(false); } };
  useEffect(() => { if (!session) fetchCaptcha(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const doLogin = async () => { if (!username.trim() || !password) { setLoginError('Username dan password wajib diisi.'); return; } if (!captchaId || !captchaAnswer.trim()) { setLoginError('Captcha wajib diisi.'); return; } setLoadingLogin(true); setLoginError(''); try { const body = await webnewApi({ path: '/user/login', method: 'POST', payload: { username: username.trim(), password, captchaId, captchaAnswer: captchaAnswer.trim() } }); const token = body?.token?.accessToken || body?.token?.token || body?.token || body?.accessToken || body?.data?.token?.accessToken || body?.data?.token; const user = body?.user || body?.data?.user || {}; const finalToken = typeof token === 'string' ? token : (token?.accessToken || token?.token); if (!finalToken) throw new Error(body?.message || 'Login gagal: token tidak ditemukan.'); const s: any = { token: finalToken, username: user?.username || username.trim(), fullname: user?.fullname || user?.nama || username.trim(), roleName: user?.role?.name || 'Admin', kodeInstansi: user?.kodeInstansi || null }; setSession(s); saveWebNewSession(s); setCaptchaAnswer(''); setLoginError(''); } catch (e: any) {
      const isNetwork = e?.code === 'WEBNEW_NETWORK' || e?.code === 'WEBNEW_TIMEOUT'; setLoginError(e?.message || (isNetwork ? 'Tidak ada koneksi internet/sinyal. Periksa jaringan lalu coba lagi.' : 'Username, password, atau captcha salah.')); if (!isNetwork) fetchCaptcha(); } finally { setLoadingLogin(false); } };
  const doLogout = () => { setSession(null); saveWebNewSession(null); setUsername(''); setPassword(''); setCaptchaId(''); setCaptchaImg(''); setCaptchaAnswer(''); fetchCaptcha(); };

  const fetchJenis = async () => {
    if (!session?.token) return;
    setLoadingJenis(true);
    setJenisError('');
    try {
      const attempts: Array<Record<string, any> | undefined> = [
        { pageNumber: 1, pageSize: 200 },
        { page: 1, pageSize: 200, limit: 200 },
        undefined,
      ];
      let uniq: { value: string; label: string }[] = [];
      let lastErr: any = null;
      for (const params of attempts) {
        try {
          const resp = await webnewApi({ path: '/jenis-ijin-cuti', method: 'GET', params, token: session.token });
          const d = resp?.data;
          const items = Array.isArray(d) ? d : (d?.data || d?.items || d?.content || d?.rows || d?.result || resp?.items || []);
          const mapped = (Array.isArray(items) ? items : [])
            .filter((x: any) => x && (x.id !== undefined && x.id !== null) && (x.nama || x.name || x.label))
            .map((x: any) => ({ value: String(x.id), label: String(x.nama || x.name || x.label) }));
          const seen = new Set<string>();
          uniq = mapped.filter((o: any) => { if (seen.has(o.value)) return false; seen.add(o.value); return true; });
          if (uniq.length > 0) break;
        } catch (e) {
          lastErr = e;
        }
      }
      if (uniq.length === 0 && lastErr) throw lastErr;
      setJenisOptions(uniq);
      if (uniq.length === 0) setJenisError('Jenis izin belum tersedia dari server. Coba muat ulang.');
    } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); }
      console.warn('Gagal memuat jenis izin/cuti:', e);
      setJenisError(e?.message || 'Gagal memuat jenis izin/cuti.');
    } finally { setLoadingJenis(false); }
  };
  useEffect(() => { if (session?.token) fetchJenis(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [session?.token]);

  const processFile = async (file: File) => { setLampiranError(''); const ext = file.name.split('.').pop()?.toLowerCase() || ''; if (!ALLOWED_MIME.includes(file.type) && !ALLOWED_EXTENSIONS.includes(ext)) { setLampiranError('Format tidak didukung. Gunakan JPG, PNG, atau PDF.'); return; } if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) { setLampiranError(`Ukuran file maksimum ${MAX_FILE_SIZE_MB} MB.`); return; } setLampiranFile(file); setResult(null); try { setLampiranPreview(await fileToDataUrl(file)); } catch { setLampiranPreview(''); } };
  const removeFile = () => { setLampiranFile(null); setLampiranPreview(''); setLampiranError(''); if (fileInputRef.current) fileInputRef.current.value = ''; };
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; if (file) processFile(file); event.target.value = ''; };
  const handleFileDrop = (event: React.DragEvent<HTMLDivElement>) => { event.preventDefault(); setIsDraggingFile(false); const file = event.dataTransfer.files?.[0]; if (file) processFile(file); };

  const validationError = !session?.token ? 'Login web admin dulu (username/password + captcha).'
    : !selectedPegawai?.id ? 'Pegawai wajib dipilih.'
    : !selectedJenis ? 'Jenis izin/penugasan wajib dipilih.'
    : !tglMulai || !tglSelesai ? 'Tanggal mulai dan selesai wajib diisi.'
    : (!lampiranFile && !(editingId && existingLampiran?.lampiran)) ? 'Lampiran wajib diunggah.' : '';

  const submit = async () => {
    setIsConfirmOpen(false); setResult(null); setSubmitting(true);
    try {
      let up = existingLampiran && editingId && !lampiranFile ? { ...existingLampiran } : null;
      if (lampiranFile) {
        up = await uploadLampiranWebnew(session!.token, '/absensi/ijin-cuti-pegawai', lampiranFile, String((selectedPegawai || pegawai)?.nama || 'Pegawai'));
      }
      if (!up?.lampiran) throw new Error('Upload lampiran gagal: respons server tidak valid.');
      const payload: any = {
        idPegawai: String(selectedPegawai.id),
        idJenisIjinCuti: String(selectedJenis),
        tanggalMulai: `${tglMulai} 00:00:00`,
        tanggalSelesai: `${tglSelesai} 00:00:00`,
        tglMulai: `${tglMulai} 00:00:00`,
        tglSelesai: `${tglSelesai} 00:00:00`,
        noSurat: noSurat.trim() || null,
        nomorSurat: noSurat.trim() || null,
        tanggalSurat: tglSurat ? `${tglSurat} 00:00:00` : null,
        tglSurat: tglSurat ? `${tglSurat} 00:00:00` : null,
        keterangan: keterangan.trim() || null,
        lampiran: up.lampiran,
        lampiranType: up.lampiranType || null,
        filename: up.filename || null,
        filesize: up.filesize || null,
        filetype: up.filetype || null,
      };
      const resp = await webnewApi({ path: editingId ? `/absensi/ijin-cuti-pegawai/${editingId}` : '/absensi/ijin-cuti-pegawai', method: editingId ? 'PUT' : 'POST', payload, token: session!.token });
      if (resp?.success === false) throw new Error(resp?.message || resp?.error || (editingId ? 'Gagal memperbarui izin/penugasan.' : 'Gagal menyimpan izin/penugasan.'));
      setResult({ ok: true, message: resp?.message || (editingId ? 'Izin/penugasan berhasil diperbarui.' : 'Izin/penugasan berhasil disimpan.'), detail: resp?.data || resp });
      if (editingId) {
        const snap = createSnapshotRef.current;
        if (snap) {
          setSelectedJenis(snap.selectedJenis); setTglMulai(snap.tglMulai); setTglSelesai(snap.tglSelesai);
          setNoSurat(snap.noSurat); setTglSurat(snap.tglSurat || ''); setKeterangan(snap.keterangan); setLampiranFile(snap.lampiranFile);
          setLampiranPreview(snap.lampiranPreview); setLampiranError(snap.lampiranError);
          if (snap.selectedPegawai !== undefined) setSelectedPegawai(snap.selectedPegawai);
          createSnapshotRef.current = null;
        }
        setEditingId(null); setExistingLampiran(null); setEditingPegawaiLabel(''); setIsEditModalOpen(false);
      }
    } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); }
      const msg = e.message || 'Gagal menyimpan izin/penugasan.';
      setResult({ ok: false, message: /unauthorized|token|401|403/i.test(msg) ? `${msg} (sesi login mungkin habis, silakan login ulang)` : msg });
    } finally { setSubmitting(false); }
  };

  const fetchRiwayat = async (targetPage = 1) => {
    if (!session?.token) { setRiwayatError('Login web admin dulu untuk melihat riwayat.'); return; }
    setLoadingRiwayat(true); setRiwayatError('');
    try {
      const params = buildWebNewListParams({
        page: targetPage,
        pageSize: riwayatPageSize,
        sortBy: 'createdAt',
        sortType: 'desc',
        tanggal1: riwayatTanggal1,
        tanggal2: riwayatTanggal2,
        kodeInstansi: riwayatKodeInstansi || undefined,
      });
      const resp = await webnewApi({ path: '/absensi/ijin-cuti-pegawai', method: 'GET', params, token: session.token });
      const list = normalizeWebNewList(resp);
      setRiwayat(list.items);
      setRiwayatTotal(list.total);
      setRiwayatPage(list.page || targetPage);
    } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); }
      setRiwayatError(e.message || 'Gagal memuat riwayat.');
    } finally { setLoadingRiwayat(false); }
  };
  const startEditRiwayat = async (item: any) => {
    createSnapshotRef.current = { selectedJenis, tglMulai, tglSelesai, noSurat, tglSurat, keterangan, lampiranFile, lampiranPreview, lampiranError, selectedPegawai };
    setEditingId(String(item.id)); setResult(null); setRiwayatError('');
    setIsEditModalOpen(true);
    removeFile();

    const applyItem = (src: any) => {
      const tMulai = String(src?.tglMulai ?? src?.tanggalMulai ?? src?.tanggal_mulai ?? src?.tanggal ?? item?.tglMulai ?? '').slice(0, 10);
      const tSelesai = String(src?.tglSelesai ?? src?.tanggalSelesai ?? src?.tanggal_selesai ?? src?.tanggal ?? item?.tglSelesai ?? '').slice(0, 10);
      if (tMulai) setTglMulai(tMulai);
      if (tSelesai) setTglSelesai(tSelesai);
      setNoSurat(src?.noSurat ?? src?.nomorSurat ?? src?.no_surat ?? item?.noSurat ?? '');
      const tSurat = String(src?.tanggalSurat ?? src?.tglSurat ?? src?.tanggal_surat ?? item?.tanggalSurat ?? item?.tglSurat ?? '').slice(0, 10);
      setTglSurat(tSurat && tSurat !== '0000-00-00' ? tSurat : '');
      setKeterangan(src?.keterangan ?? src?.ket ?? item?.keterangan ?? '');
      const jenisId = src?.idJenisIjinCuti ?? src?.id_jenis_ijin_cuti ?? src?.jenisIjinCutiId ?? item?.idJenisIjinCuti ?? item?.id_jenis_ijin_cuti;
      if (jenisId) setSelectedJenis(String(jenisId));

      const pegId = src?.idPegawai ?? src?.id_pegawai ?? src?.pegawaiId ?? item?.idPegawai ?? item?.id_pegawai;
      const pegNama = src?.nama ?? src?.namaPegawai ?? item?.nama ?? item?.namaPegawai ?? '';
      const pegNip = src?.nip ?? src?.nipPegawai ?? item?.nip ?? item?.nipPegawai ?? '';
      if (pegId) {
        setSelectedPegawai((prev: any) => ({
          ...(prev || {}),
          id: String(pegId),
          nip: pegNip || prev?.nip || '',
          nama: pegNama || prev?.nama || '',
        }));
      }
      setEditingPegawaiLabel(pegNama ? `${pegNama}${pegNip ? ` (${pegNip})` : ''}` : '');

      const lamp = src?.lampiran ?? src?.lampiranUrl ?? src?.fileLampiran ?? item?.lampiran ?? item?.lampiranUrl ?? item?.fileLampiran ?? '';
      setExistingLampiran(lamp ? {
        lampiran: String(lamp),
        lampiranType: src?.lampiranType || src?.filetype || item?.lampiranType || item?.filetype || '',
        filename: src?.filename || item?.filename || '',
        filesize: src?.filesize ?? item?.filesize ?? null,
        filetype: src?.filetype || src?.lampiranType || item?.filetype || item?.lampiranType || '',
      } : null);
    };

    // isi dulu dari row agar modal tidak kosong
    applyItem(item);

    // lalu ambil detail lengkap dari server (sumber utama)
    if (session?.token && item?.id) {
      try {
        const resp = await webnewApi({ path: `/absensi/ijin-cuti-pegawai/${item.id}`, method: 'GET', token: session.token });
        const detail = resp?.data ?? resp?.result ?? resp;
        if (detail && typeof detail === 'object') applyItem(detail);
      } catch (e: any) {
        // tetap pakai data row; tampilkan warning ringan
        console.warn('Gagal memuat detail izin/penugasan:', e?.message || e);
      }
    }
  };
  const cancelEdit = () => {
    const snap = createSnapshotRef.current;
    if (snap) {
      setSelectedJenis(snap.selectedJenis);
      setTglMulai(snap.tglMulai);
      setTglSelesai(snap.tglSelesai);
      setNoSurat(snap.noSurat);
      setTglSurat(snap.tglSurat || '');
      setKeterangan(snap.keterangan);
      setLampiranFile(snap.lampiranFile);
      setLampiranPreview(snap.lampiranPreview);
      setLampiranError(snap.lampiranError);
      if (snap.selectedPegawai !== undefined) setSelectedPegawai(snap.selectedPegawai);
      createSnapshotRef.current = null;
    }
    setEditingId(null);
    setExistingLampiran(null);
    setEditingPegawaiLabel('');
    setIsEditModalOpen(false);
    setResult(null);
  };

  const isPendingStatus = (item: any) => {
    const s = item?.status;
    const st = String(s ?? '').trim().toLowerCase();
    if (s === 0 || s === '0') return true;
    if (st === 'pending' || st === 'menunggu' || st === 'diajukan' || st === 'proses' || st === 'belum disetujui' || st === 'belum diverifikasi') return true;
    // some APIs use statusIjin/statusPengajuan
    const s2 = String(item?.statusPengajuan ?? item?.statusIjin ?? '').trim().toLowerCase();
    if (s2 === 'pending' || s2 === 'menunggu' || s2 === 'diajukan' || s2 === 'belum disetujui' || s2 === 'belum diverifikasi') return true;
    // if status is explicitly approved/rejected, not pending
    if (s === 1 || s === '1' || s === 2 || s === '2') return false;
    if (st.includes('setuj') || st.includes('tolak') || st.includes('reject') || st.includes('approve')) return false;
    return false;
  };

  const approveRiwayat = async (id: string) => {
    if (!session?.token) return;
    setApprovingId(id);
    setRiwayatError('');
    try {
      const resp = await webnewApi({
        path: '/absensi/ijin-cuti-pegawai/update-status',
        method: 'PUT',
        payload: { id: String(id), status: 1 },
        token: session.token,
      });
      if (resp?.success === false) throw new Error(resp?.message || resp?.error || 'Gagal menyetujui.');
      setRiwayat(prev => prev.map((x: any) => x.id === id ? { ...x, status: 1, statusText: 'Disetujui', statusPengajuan: 'Disetujui' } : x));
      setConfirmApproveId(null);
    } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); }
      setRiwayatError(e.message || 'Gagal menyetujui izin.');
    } finally {
      setApprovingId(null);
    }
  };

  const approveAllPending = async () => {
    if (!session?.token) return;
    const pendingItems = riwayat.filter(isPendingStatus);
    if (pendingItems.length === 0) { setConfirmApproveAll(false); return; }
    setApprovingAll(true);
    setRiwayatError('');
    let okCount = 0;
    let failCount = 0;
    for (const item of pendingItems) {
      try {
        const resp = await webnewApi({
          path: '/absensi/ijin-cuti-pegawai/update-status',
          method: 'PUT',
          payload: { id: String(item.id), status: 1 },
          token: session.token,
        });
        if (resp?.success === false) throw new Error(resp?.message || resp?.error || 'Gagal');
        okCount += 1;
        setRiwayat(prev => prev.map((x: any) => x.id === item.id ? { ...x, status: 1, statusText: 'Disetujui', statusPengajuan: 'Disetujui' } : x));
      } catch (e: any) {
        if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); setRiwayatError('Sesi login habis. Silakan login ulang.'); break; }
        failCount += 1;
      }
    }
    setApprovingAll(false);
    setConfirmApproveAll(false);
    if (failCount > 0) setRiwayatError(`Setujui massal selesai: ${okCount} berhasil, ${failCount} gagal.`);
    if (okCount > 0 && failCount === 0) setRiwayatError('');
  };

  const deleteRiwayat = async (id: string) => { if (!session?.token) return; setDeletingId(id); try { const resp = await webnewApi({ path: `/absensi/ijin-cuti-pegawai/${id}`, method: 'DELETE', token: session.token }); if (resp?.success === false) throw new Error(resp?.message || resp?.error || 'Gagal menghapus.'); setRiwayat(prev => prev.filter((x: any) => x.id !== id)); setConfirmDeleteId(null); } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); } setRiwayatError(e.message || 'Gagal menghapus.'); } finally { setDeletingId(null); } };

  if (!pegawai) return <ServerDataNotice message="Menu Izin Penugasan membutuhkan data pegawai dari server. Buka Beranda agar sesi server termuat, lalu coba buka menu ini lagi." />;
  const activePegawai = selectedPegawai || pegawai;
  const selectedJenisLabel = jenisOptions.find(o => o.value === selectedJenis)?.label || '-';

  return (
    <div className="w-full mx-auto bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700 relative z-20">
      <div className="w-full space-y-5">
        {canSearchPegawai ? (
          <div className="p-4 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-200/60 dark:border-slate-700/50 relative z-30">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div><p className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Pengajuan Untuk</p><p className="text-sm font-bold text-slate-800 dark:text-slate-200">{selectedPegawai ? selectedPegawai.nama : pegawai.nama}</p><p className="text-xs text-slate-500">NIP: {selectedPegawai ? selectedPegawai.nip : pegawai.nip}</p></div>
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
          <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-200/60 dark:border-blue-700/50"><p className="text-xs font-bold text-slate-800 dark:text-slate-100">{pegawai.nama}</p><p className="text-xs text-slate-500">{pegawai.nip}</p></div>
        )}

        <div className="space-y-6">
          <div>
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
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Jenis Izin / Penugasan <span className="text-red-500">*</span></label>
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0"><Select value={selectedJenis} onChange={setSelectedJenis} options={jenisOptions} placeholder={loadingJenis ? 'Memuat jenis...' : 'Pilih jenis izin/penugasan'} /></div>
                {session && <button type="button" onClick={fetchJenis} disabled={loadingJenis} className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60"><RefreshCw className={`w-3.5 h-3.5 ${loadingJenis ? 'animate-spin' : ''}`} />Muat</button>}
              </div>
              {!loadingJenis && jenisOptions.length === 0 && session && <p className="mt-1.5 text-[11px] text-amber-600">{jenisError || 'Jenis izin belum termuat. Klik "Muat" untuk mencoba lagi.'}</p>}
              {jenisError && jenisOptions.length > 0 && <p className="mt-1.5 text-[11px] text-amber-600">{jenisError}</p>}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <DatePicker label="Tanggal Mulai *" value={tglMulai} onChange={setTglMulai} />
              <DatePicker label="Tanggal Selesai *" value={tglSelesai} onChange={setTglSelesai} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">No. Surat (opsional)</label>
                <input type="text" value={noSurat} onChange={(e) => setNoSurat(e.target.value)} className="w-full px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 text-slate-900 dark:text-white" placeholder="Nomor surat..." />
              </div>
              <div>
                <DatePicker label="Tanggal Surat (opsional)" value={tglSurat} onChange={setTglSurat} />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Keterangan</label>
              <textarea rows={3} value={keterangan} onChange={(e) => setKeterangan(e.target.value)} className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-4 py-3 text-sm resize-none text-slate-900 dark:text-white" placeholder="Keterangan..." />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Lampiran / Bukti <span className="text-red-500">*</span></label>
              {lampiranFile ? (
                <div className="flex items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50/70 p-3 dark:border-sky-900/50 dark:bg-sky-950/20">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-sky-600 shadow-sm dark:bg-slate-800 dark:text-sky-400 overflow-hidden">{lampiranPreview && lampiranFile.type.startsWith('image/') ? <img src={lampiranPreview} alt="" className="w-full h-full object-cover" /> : <FileText className="h-5 w-5" />}</div>
                  <div className="min-w-0 flex-1"><p className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">{lampiranFile.name}</p><p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{formatFileSize(lampiranFile.size)} · Siap dilampirkan</p></div>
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


            {result && (<div className={`p-4 rounded-xl border text-sm ${result.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-900/20 dark:border-emerald-800 dark:text-emerald-300' : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-900/20 dark:border-rose-800 dark:text-rose-300'}`}><div className="flex items-start gap-2">{result.ok ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />}<div className="min-w-0"><div className="font-semibold">{result.message}</div>{result.ok && result.detail?.id && <div className="mt-1.5 text-xs opacity-90 break-all">ID: {result.detail.id}</div>}</div></div></div>)}

            <button type="button" disabled={submitting} onClick={() => { if (validationError) { setResult({ ok: false, message: validationError }); return; } setResult(null); setIsConfirmOpen(true); }} className="w-full bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 shadow-sm transition-colors">
              {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
              {submitting ? 'Mengirim...' : 'Simpan Izin / Penugasan'}
            </button>
          </div>
        </div>
      </div>

      <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-700">
        <div className="flex flex-col gap-3 mb-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Riwayat Izin / Penugasan</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Tarik data dari web admin berdasarkan rentang tanggal dan instansi.</p>
            </div>
            {(() => {
              const pendingCount = riwayat.filter(isPendingStatus).length;
              if (pendingCount <= 0) return null;
              return confirmApproveAll ? (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">Setujui {pendingCount} data pending?</span>
                  <button type="button" onClick={() => void approveAllPending()} disabled={approvingAll} className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60">{approvingAll ? 'Memproses...' : 'Ya, Setujui Semua'}</button>
                  <button type="button" onClick={() => setConfirmApproveAll(false)} disabled={approvingAll} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200">Batal</button>
                </div>
              ) : (
                <button type="button" onClick={() => { setConfirmApproveAll(true); setConfirmApproveId(null); setConfirmDeleteId(null); }} disabled={approvingAll || loadingRiwayat} className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60 transition-colors shrink-0">
                  <CheckCircle2 className="w-4 h-4" /> Setujui Semua ({pendingCount})
                </button>
              );
            })()}
          </div>
          <div className="grid grid-cols-2 xl:grid-cols-[180px_180px_minmax(0,1fr)] gap-3 items-end">
            <div><DatePicker label="Dari Tanggal" value={riwayatTanggal1} onChange={setRiwayatTanggal1} /></div>
            <div><DatePicker label="Sampai Tanggal" value={riwayatTanggal2} onChange={setRiwayatTanggal2} /></div>
            <div className="col-span-2 xl:col-span-1 min-w-0">
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Instansi</label>
              <div className="flex items-end gap-2">
                <div className="relative min-w-0 flex-1" ref={opdRiwayatRef}>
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
                <button type="button" onClick={() => fetchRiwayat(1)} disabled={loadingRiwayat} aria-label="Tarik Riwayat" title="Tarik Riwayat" className="inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 transition-colors h-11 shrink-0">{loadingRiwayat ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}</button>
              </div>
            </div>
          </div>
        </div>
        {riwayatError && <div className="mb-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">{riwayatError}</div>}
        <div className="space-y-2">
          {riwayat.length === 0 && !loadingRiwayat ? <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-sm text-slate-500 text-center">Belum ada data. Klik "Tarik Riwayat".</div> : riwayat.map((item: any) => {
            const lampiranUrl = resolveWebnewLampiranUrl(item.lampiran || item.lampiranUrl || item.fileLampiran);
            const pending = isPendingStatus(item);
            const statusLabel = item.statusText || item.statusPengajuan || item.statusIjin || (item.status === 1 || item.status === '1' ? 'Disetujui' : (item.status === 0 || item.status === '0' ? 'Pending' : (item.status ?? '-')));
            return (
            <div key={item.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">{item.nama || '-'} <span className="text-slate-400 font-normal">({item.nip || '-'})</span></div>
                <div className="text-[11px] text-slate-500 mt-0.5">{String(item.tglMulai || '').slice(0,10)} s/d {String(item.tglSelesai || '').slice(0,10)} • {item.jenisIjinCuti || '-'}</div>
                <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                  <span>Status:</span>
                  <span className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold ${pending ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' : (String(statusLabel).toLowerCase().includes('setuj') ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300')}`}>{String(statusLabel)}</span>
                  {item.unitKerja ? <span className="truncate">• {item.unitKerja}</span> : null}
                </div>
                {lampiranUrl && (
                  <button type="button" onClick={() => setPreviewLampiran({ url: buildWebnewFileProxyUrl(lampiranUrl, session?.token), name: String(item.filename || item.nama || 'Lampiran'), isImage: isImageLampiran(item) })} className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300">
                    <FileText className="w-3.5 h-3.5" /> Lihat Lampiran
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {confirmApproveId === item.id ? (<><button type="button" onClick={() => approveRiwayat(item.id)} disabled={approvingId === item.id} className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60">{approvingId === item.id ? 'Menyetujui...' : 'Ya, Setujui'}</button><button type="button" onClick={() => setConfirmApproveId(null)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200">Batal</button></>)
                : confirmDeleteId === item.id ? (<><button type="button" onClick={() => deleteRiwayat(item.id)} disabled={deletingId === item.id} className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-60">{deletingId === item.id ? 'Menghapus...' : 'Ya, Hapus'}</button><button type="button" onClick={() => setConfirmDeleteId(null)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200">Batal</button></>)
                : (<>
                    {pending && <button type="button" onClick={() => { setConfirmApproveId(item.id); setConfirmDeleteId(null); }} className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors">Setujui</button>}
                    <button type="button" onClick={() => startEditRiwayat(item)} className="px-3 py-2 rounded-lg border border-sky-200 text-sky-700 hover:bg-sky-50 dark:border-sky-800 dark:text-sky-300 dark:hover:bg-sky-900/20 text-xs font-semibold transition-colors">Edit</button>
                    <button type="button" onClick={() => { setConfirmDeleteId(item.id); setConfirmApproveId(null); }} className="px-3 py-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:hover:bg-rose-900/20 text-xs font-semibold transition-colors">Hapus</button>
                  </>)}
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
                <div><span className="text-[13px] font-bold text-[var(--app-fg)]">Edit Izin / Penugasan</span><p className="text-[11px] text-slate-500 mt-0.5">Perbarui data izin/penugasan yang dipilih.</p></div>
                <button type="button" aria-label="Tutup" onClick={cancelEdit} className="grid size-8 place-items-center rounded-lg text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)]"><X className="w-4 h-4" /></button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40">
                  <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Pegawai</p>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 mt-0.5">{editingPegawaiLabel || selectedPegawai?.nama || pegawai?.nama || '-'}</p>
                  {(selectedPegawai?.nip || pegawai?.nip) && <p className="text-[11px] text-slate-500 mt-0.5">NIP: {selectedPegawai?.nip || pegawai?.nip}</p>}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Jenis Izin / Penugasan <span className="text-red-500">*</span></label>
                  <Select value={selectedJenis} onChange={setSelectedJenis} options={jenisOptions} placeholder={loadingJenis ? 'Memuat...' : 'Pilih jenis izin/penugasan'} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <DatePicker label="Tanggal Mulai *" value={tglMulai} onChange={setTglMulai} />
                  <DatePicker label="Tanggal Selesai *" value={tglSelesai} onChange={setTglSelesai} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Nomor Surat</label>
                    <input value={noSurat} onChange={e => setNoSurat(e.target.value)} className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500" placeholder="Nomor surat (opsional)" />
                  </div>
                  <DatePicker label="Tanggal Surat (opsional)" value={tglSurat} onChange={setTglSurat} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Keterangan</label>
                  <textarea rows={3} value={keterangan} onChange={e => setKeterangan(e.target.value)} className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-4 py-3 text-sm font-semibold resize-none focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 text-slate-900 dark:text-white" placeholder="Keterangan (opsional)..." />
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
              <div className="flex items-center justify-between border-b border-[var(--app-border)] px-4 py-3"><span className="text-[13px] font-bold text-[var(--app-fg)]">Konfirmasi Izin / Penugasan</span><button type="button" aria-label="Tutup" onClick={() => setIsConfirmOpen(false)} className="grid size-7 place-items-center rounded-lg text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)]"><X className="w-3.5 h-3.5" /></button></div>
              <div className="space-y-1 px-4 py-3.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300"><p className="font-semibold text-[var(--app-fg)]">{activePegawai?.nama} ({activePegawai?.nip})</p><p>{selectedJenisLabel}</p><p>{tglMulai} s/d {tglSelesai}</p></div>
              <div className="grid grid-cols-2 gap-2 border-t border-[var(--app-border)] bg-slate-50/60 px-4 py-3 dark:bg-slate-900/20"><button type="button" onClick={() => setIsConfirmOpen(false)} className="h-9 rounded-lg border border-[var(--app-border)] bg-[var(--app-card)] text-xs font-semibold text-[var(--app-fg)] transition-colors hover:bg-[var(--app-accent)]">Batal</button><button type="button" onClick={submit} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-xs font-semibold text-white transition-all"><Check className="w-3.5 h-3.5" /> Ya, Simpan</button></div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
