import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, CheckCircle2, FileText, Loader2, RefreshCw, Search, Send, UploadCloud, X } from 'lucide-react';
import WebNewAdminLoginCard, { type WebNewSession } from '../components/WebNewAdminLoginCard';
import { AnimatePresence, motion } from 'motion/react';
import { useAppContext } from '../context/AppContext';
import ServerDataNotice from '../components/ServerDataNotice';
import DatePicker from '../components/ui/DatePicker';
import Select from '../components/ui/Select';
import TimePicker from '../components/ui/TimePicker';
import { usePegawaiSearch } from '../hooks/usePegawaiSearch';
import { loadPegawaiSearchList } from '../lib/pegawaiData';
import { getTodayWIB } from '../lib/dateFormatter';
import { useBackButton } from '../hooks/useBackButton';
import { webnewApi, loadWebNewSession, saveWebNewSession, resolveWebnewLampiranUrl, isImageLampiran, buildWebnewFileProxyUrl } from '../lib/webnewApi';
import { loadOpdList, type OPD } from '../data/opd';
import { normalizeWebNewList, buildWebNewListParams } from '../lib/webnewList';
import WebNewPagination from '../components/WebNewPagination';
import WebNewLampiranPreview from '../components/WebNewLampiranPreview';




function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file lampiran'));
    reader.readAsDataURL(file);
  });
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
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

type EkinerjaIndicatorOption = {
  key: string;
  id: string;
  indikator: string;
  rhkId: string;
  rhk: string;
  target?: string;
  idTupoksi?: string;
  raw: any;
};

type EkinerjaReference = {
  raw: any;
  indicators: EkinerjaIndicatorOption[];
  rencanaAksi: any[];
  periodeId: string | null;
  skpId: string | null;
  label: string;
};

function parseEkinerjaReference(resp: any): EkinerjaReference {
  const raw = resp && typeof resp === 'object' && 'data' in resp ? resp.data : resp;
  const root = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const rawList = Array.isArray(raw)
    ? raw
    : (Array.isArray(root.indikator) ? root.indikator
      : (Array.isArray(root.data) ? root.data : (Array.isArray(root.items) ? root.items : [])));
  const indicators: EkinerjaIndicatorOption[] = [];
  rawList.forEach((it: any, idx: number) => {
    if (!it || typeof it !== 'object') return;
    const indikator = String(it.indikator || it.indikatorKerja || it.uraian || it.nama || '').trim();
    if (!indikator) return;
    const rhkObj = it.rhk && typeof it.rhk === 'object' ? it.rhk : null;
    const rhk = String(
      typeof it.rhk === 'string'
        ? it.rhk
        : (rhkObj?.nama || it.namaRhk || it.rhkNama || it.namaTupoksi || it.tupoksi || it.uraianTupoksi || '')
    ).trim();
    const rhkId = String(it.rhkId ?? it.rhk_id ?? rhkObj?.id ?? it.idTupoksi ?? it.tupoksiId ?? '').trim();
    const id = String(it.id ?? idx);
    indicators.push({
      key: `${rhkId || rhk || 'rhk'}-${id}`,
      id,
      indikator,
      rhkId: rhkId || rhk,
      rhk: rhk || (rhkId ? `Tupoksi ${rhkId}` : 'Tupoksi'),
      target: it.target != null ? String(it.target) : undefined,
      idTupoksi: it.idTupoksi != null ? String(it.idTupoksi) : undefined,
      raw: it,
    });
  });
  const rencanaAksi = Array.isArray(root.rencanaAksi)
    ? root.rencanaAksi
    : (Array.isArray(root.rencana_aksi) ? root.rencana_aksi : []);
  const periode = root.periodeRencanaAksi || root.periode || null;
  const skp = root.skp || null;
  const label = [String(periode?.nama || '').trim(), String(root.tahun || '').trim()].filter(Boolean).join(' ');
  return {
    raw: root,
    indicators,
    rencanaAksi,
    periodeId: periode?.id != null ? String(periode.id) : null,
    skpId: skp?.id != null ? String(skp.id) : null,
    label,
  };
}

const MAX_FILE_SIZE_MB = 5;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp', 'application/pdf'];
const ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'pdf'];

const JENIS_OPTIONS = [
  { value: 'NON_TUPOKSI', label: 'Non Tupoksi' },
  { value: 'TUPOKSI', label: 'Tupoksi' },
];

export default function KendalaProduktivitas() {
  const { pegawai, userRole, tabPermissions } = useAppContext();
  const canSearchPegawai = userRole === 'admin' || tabPermissions.allowSearchKendalaProduktivitas || tabPermissions.allowSearchPegawai;

  const [pegawaiList, setPegawaiList] = useState<any[]>([]);

  // webnew auth
  const [session, setSession] = useState<WebNewSession | null>(() => loadWebNewSession());
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [captchaId, setCaptchaId] = useState('');
  const [captchaImg, setCaptchaImg] = useState<string>('');
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [loadingCaptcha, setLoadingCaptcha] = useState(false);
  const [loadingLogin, setLoadingLogin] = useState(false);
  const [loginError, setLoginError] = useState('');

  // form
  const [jenis, setJenis] = useState<'NON_TUPOKSI' | 'TUPOKSI'>('NON_TUPOKSI');
  const [tanggalMulai, setTanggalMulai] = useState(getTodayWIB());
  const [jamMulai, setJamMulai] = useState('07:30');
  const [tanggalSelesai, setTanggalSelesai] = useState(getTodayWIB());
  const [jamSelesai, setJamSelesai] = useState('09:30');
  const [uraianNonTupoksi, setUraianNonTupoksi] = useState('');
  const [deskrNonTupoksi, setDeskrNonTupoksi] = useState('');
  const [tupoksiQuery, setTupoksiQuery] = useState('');
  const [selectedTupoksi, setSelectedTupoksi] = useState<any | null>(null);
  const [showTupoksiDropdown, setShowTupoksiDropdown] = useState(false);
  const tupoksiRef = useRef<HTMLDivElement>(null);
  const tupoksiEditRef = useRef<HTMLDivElement>(null);
  const [indikatorQuery, setIndikatorQuery] = useState('');
  const [selectedIndikator, setSelectedIndikator] = useState<EkinerjaIndicatorOption | null>(null);
  const [showIndikatorDropdown, setShowIndikatorDropdown] = useState(false);
  const indikatorRef = useRef<HTMLDivElement>(null);
  const indikatorEditRef = useRef<HTMLDivElement>(null);
  const [indikatorKerja, setIndikatorKerja] = useState('');
  const [rencanaAksi, setRencanaAksi] = useState('');
  const [deskrTupoksi, setDeskrTupoksi] = useState('');
  const [ekinerjaRef, setEkinerjaRef] = useState<EkinerjaReference | null>(null);
  const [loadingEkinerja, setLoadingEkinerja] = useState(false);
  const [ekinerjaError, setEkinerjaError] = useState('');
  const [masterTupoksiList, setMasterTupoksiList] = useState<any[]>([]);
  const [loadingMasterTupoksi, setLoadingMasterTupoksi] = useState(false);

  const [lampiranFile, setLampiranFile] = useState<File | null>(null);
  const [lampiranPreview, setLampiranPreview] = useState<string>('');
  const [lampiranError, setLampiranError] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editFileInputRef = useRef<HTMLInputElement>(null);

  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string; detail?: any } | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  useBackButton(() => { setIsConfirmOpen(false); return true; }, isConfirmOpen);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        const data = await loadPegawaiSearchList();
        if (mounted) setPegawaiList(Array.isArray(data) ? data : []);
      } catch {}
    };
    init();
    return () => { mounted = false; };
  }, []);

  const {
    selectedPegawai,
    setSelectedPegawai,
    searchPegawai,
    setSearchPegawai,
    showPegawaiDropdown,
    setShowPegawaiDropdown,
    pegawaiDropdownRef,
    filteredPegawai,
  } = usePegawaiSearch(pegawaiList, { maxResults: 50 });

  useEffect(() => {
    if (!selectedPegawai && pegawai?.id) {
      setSelectedPegawai({ id: pegawai.id, nip: pegawai.nip, nama: pegawai.nama, kode_instansi: pegawai.kode_instansi, instansi: pegawai.instansi, unor: pegawai.unor, nama_instansi: pegawai.instansi });
    }
  }, [pegawai, selectedPegawai]);

  const fetchCaptcha = async () => {
    setLoadingCaptcha(true); setLoginError(''); setCaptchaAnswer('');
    try {
      const cap = await webnewApi({ path: '/user/captcha', method: 'GET' });
      const data = cap?.data || cap;
      const id = data?.captchaId || data?.id;
      if (!id) throw new Error('Captcha ID tidak ditemukan.');
      const img = await webnewApi({ path: `/user/captcha/image/${id}`, method: 'GET' });
      if (!img?.base64) throw new Error('Gambar captcha gagal dimuat.');
      setCaptchaId(id);
      setCaptchaImg(`data:${img.contentType || 'image/png'};base64,${img.base64}`);
    } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); }
      setLoginError(e?.message || 'Gagal memuat captcha. Periksa koneksi internet/sinyal.'); setCaptchaId(''); setCaptchaImg('');
    } finally { setLoadingCaptcha(false); }
  };

  useEffect(() => { if (!session) fetchCaptcha(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  useEffect(() => { loadOpdList().then(setOpdList).catch(() => {}); }, []);
  useEffect(() => {
    const ownKode = String(selectedPegawai?.kode_instansi || pegawai?.kode_instansi || session?.kodeInstansi || '').trim();
    if (ownKode) setRiwayatKodeInstansi(prev => prev || ownKode);
  }, [selectedPegawai?.kode_instansi, pegawai?.kode_instansi, session?.kodeInstansi]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (opdRiwayatRef.current && !opdRiwayatRef.current.contains(e.target as Node)) setShowOpdRiwayatDropdown(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const ekinerjaIndicators = useMemo(() => ekinerjaRef?.indicators || [], [ekinerjaRef]);

  const tupoksiList = useMemo(() => {
    const map = new Map<string, { id: string; rhkId: string; nama: string; idTupoksi?: string; indicators: EkinerjaIndicatorOption[]; source: 'ekinerja' | 'master' }>();
    for (const it of ekinerjaIndicators) {
      const key = it.rhkId || it.rhk;
      if (!key) continue;
      const existing = map.get(key);
      if (existing) {
        existing.indicators.push(it);
        if (!existing.idTupoksi && it.idTupoksi) existing.idTupoksi = it.idTupoksi;
      } else {
        map.set(key, { id: key, rhkId: it.rhkId, nama: it.rhk, idTupoksi: it.idTupoksi, indicators: [it], source: 'ekinerja' });
      }
    }
    const ek = Array.from(map.values());
    if (ek.length > 0) return ek;
    // Fallback: master tupoksi (tanpa indikator e-kinerja)
    return masterTupoksiList.map((t: any) => ({
      id: String(t.id),
      rhkId: String(t.id),
      nama: String(t.nama || t.name || t.uraian || ''),
      idTupoksi: String(t.id),
      indicators: [] as EkinerjaIndicatorOption[],
      source: 'master' as const,
    })).filter((t: any) => t.id && t.nama);
  }, [ekinerjaIndicators, masterTupoksiList]);

  const indikatorList = useMemo(() => {
    if (!selectedTupoksi) return [] as EkinerjaIndicatorOption[];
    const group = tupoksiList.find((t) => t.id === selectedTupoksi.id);
    if (group) return group.indicators;
    return ekinerjaIndicators.filter((it) => (it.rhkId || it.rhk) === selectedTupoksi.id);
  }, [selectedTupoksi, tupoksiList, ekinerjaIndicators]);

  const pickRencanaAksi = (ind: EkinerjaIndicatorOption | null) => {
    const list = ekinerjaRef?.rencanaAksi || [];
    if (!ind || list.length === 0) return '';
    const hasRhk = list.some((x: any) => x && (x.rhkId != null || x.rhk_id != null));
    const filtered = hasRhk
      ? list.filter((x: any) => String(x.rhkId ?? x.rhk_id ?? '') === String(ind.raw?.rhkId ?? ind.rhkId ?? '') && (!(x.indikatorId ?? x.indikator_id) || String(x.indikatorId ?? x.indikator_id) === String(ind.id)))
      : list;
    const first = filtered[0];
    return String(first?.deskripsi || first?.rencanaAksi || '');
  };

  const selectTupoksi = (t: any) => {
    setSelectedTupoksi(t);
    setTupoksiQuery('');
    setShowTupoksiDropdown(false);
    setSelectedIndikator(null);
    setIndikatorQuery('');
    setIndikatorKerja('');
    setRencanaAksi('');
  };

  const selectIndikator = (it: EkinerjaIndicatorOption) => {
    setSelectedIndikator(it);
    setIndikatorKerja(it.indikator);
    setIndikatorQuery('');
    setShowIndikatorDropdown(false);
    setRencanaAksi(pickRencanaAksi(it));
  };

  const fetchMasterTupoksi = async (opts?: { pegawaiId?: string; nip?: string }) => {
    if (!session?.token) return;
    setLoadingMasterTupoksi(true);
    try {
      const pegawaiId = String(opts?.pegawaiId || selectedPegawai?.id || '').trim();
      const nip = String(opts?.nip || selectedPegawai?.nip || pegawai?.nip || '').trim();
      const kodeInstansi = String(selectedPegawai?.kode_instansi || pegawai?.kode_instansi || session?.kodeInstansi || '').trim();
      const baseParams: any = { pageNumber: 1, pageSize: 500, page: 1, limit: 500 };

      const candidates: Array<{ path: string; params?: any; base?: 'old' | 'webnew' }> = [];
      // 1) Sesuai akun pegawai (web-new style) - coba beberapa variasi
      if (pegawaiId) {
        candidates.push({ path: '/tupoksi', params: { ...baseParams, idPegawai: pegawaiId, pegawaiId } });
        candidates.push({ path: '/master/tupoksi', params: { ...baseParams, idPegawai: pegawaiId, pegawaiId } });
        // Endpoint presensi lama (sesuai web admin lama): /api/master/tupoksi/tupoksi-jdbc/{idPegawai}/null
        candidates.push({ path: `/master/tupoksi/tupoksi-jdbc/${encodeURIComponent(pegawaiId)}/null`, params: { 'page.page': 1, 'page.size': 500 }, base: 'old' });
        candidates.push({ path: `/master/tupoksi/tupoksi-jdbc/${encodeURIComponent(pegawaiId)}/-`, params: { 'page.page': 1, 'page.size': 500 }, base: 'old' });
      }
      if (nip) {
        candidates.push({ path: '/tupoksi', params: { ...baseParams, nip } });
      }
      // 2) Fallback per instansi
      candidates.push({ path: '/tupoksi', params: { ...baseParams, ...(kodeInstansi ? { kodeInstansi, kode_instansi: kodeInstansi } : {}) } });
      candidates.push({ path: '/master/tupoksi', params: { ...baseParams, ...(kodeInstansi ? { kodeInstansi, kode_instansi: kodeInstansi } : {}) } });
      // 3) Fallback umum
      candidates.push({ path: '/tupoksi', params: baseParams });

      for (const c of candidates) {
        try {
          const resp = await webnewApi({ path: c.path, method: 'GET', params: c.params, token: session.token, ...(c.base ? { base: c.base } : {}) });
          const items = Array.isArray(resp?.data) ? resp.data : (resp?.data?.data || resp?.items || resp?.content || resp?.rows || []);
          const mapped = (Array.isArray(items) ? items : []).map((x: any) => ({
            id: String(x.id ?? x.kode ?? x.idTupoksi ?? ''),
            nama: String(x.nama || x.name || x.uraian || x.tupoksi || x.tugas || x.namaTupoksi || x.uraianTupoksi || '')
          })).filter((x: any) => x.id && x.nama);
          if (mapped.length > 0) {
            setMasterTupoksiList(mapped);
            return;
          }
        } catch {
          // coba kandidat berikutnya
        }
      }
    } finally {
      setLoadingMasterTupoksi(false);
    }
  };

  const fetchEkinerja = async (nipValue?: string) => {
    if (!session?.token) return;
    const nip = String(nipValue || selectedPegawai?.nip || pegawai?.nip || '').trim();
    if (!nip) { setEkinerjaRef(null); return; }
    setLoadingEkinerja(true);
    setEkinerjaError('');
    try {
      let resp: any = null;
      let lastErr: any = null;
      const tahunNow = new Date().getFullYear();
      const attempts = [
        { path: '/absensi/manual-tukin/ekinerja', params: { nip, tahun: tahunNow } },
        { path: '/absensi/manual-tukin/ekinerja', params: { nip } },
        { path: '/absensi/manual-tukin/ekinerja', params: { nip: nip.replace(/\s+/g, ''), tahun: tahunNow } },
        { path: '/absensi/manual-tukin/ekinerja', params: { nip: nip.replace(/\s+/g, '') } },
      ];
      for (const a of attempts) {
        try {
          resp = await webnewApi({ path: a.path, method: 'GET', params: a.params, token: session.token });
          lastErr = null;
          break;
        } catch (e: any) {
          lastErr = e;
          if (e?.code === 'WEBNEW_AUTH') throw e;
        }
      }
      if (lastErr) throw lastErr;
      const parsed = parseEkinerjaReference(resp);
      setEkinerjaRef(parsed);
      if (parsed.indicators.length === 0) {
        setEkinerjaError('Referensi e-kinerja tidak memiliki indikator untuk NIP ini. Sistem mencoba memuat Tupoksi sesuai pegawai (fallback).');
        void fetchMasterTupoksi({ pegawaiId: selectedPegawai?.id, nip });
      }
    } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); }
      setEkinerjaRef(null);
      const msg = e?.message || 'Gagal memuat referensi e-kinerja.';
      setEkinerjaError(`${msg}. Server e-kinerja presensi sedang bermasalah; sistem mencoba memuat Tupoksi sesuai pegawai sebagai fallback.`);
      // Fallback agar form tetap bisa dipakai (coba tupoksi per pegawai dulu)
      void fetchMasterTupoksi({ pegawaiId: selectedPegawai?.id, nip });
    } finally {
      setLoadingEkinerja(false);
    }
  };
  useEffect(() => {
    setSelectedTupoksi(null);
    setTupoksiQuery('');
    setSelectedIndikator(null);
    setIndikatorQuery('');
    setIndikatorKerja('');
    setRencanaAksi('');
    setMasterTupoksiList([]);
    setEkinerjaError('');
    if (session?.token) fetchEkinerja(String(selectedPegawai?.nip || pegawai?.nip || ''));
    else { setEkinerjaRef(null); setMasterTupoksiList([]); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.token, selectedPegawai?.nip, pegawai?.nip, selectedPegawai?.id]);

  useEffect(() => {
    if (session?.token && masterTupoksiList.length === 0) void fetchMasterTupoksi({ pegawaiId: selectedPegawai?.id, nip: selectedPegawai?.nip });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.token]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      const target = e.target as Node;
      const inTupoksi = tupoksiRef.current?.contains(target) || tupoksiEditRef.current?.contains(target);
      const inIndikator = indikatorRef.current?.contains(target) || indikatorEditRef.current?.contains(target);
      if (!inTupoksi) setShowTupoksiDropdown(false);
      if (!inIndikator) setShowIndikatorDropdown(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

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
      const isNetwork = e?.code === 'WEBNEW_NETWORK' || e?.code === 'WEBNEW_TIMEOUT';
      setLoginError(e?.message || (isNetwork ? 'Tidak ada koneksi internet/sinyal. Periksa jaringan lalu coba lagi.' : 'Username, password, atau captcha salah.'));
      if (!isNetwork) fetchCaptcha();
    } finally { setLoadingLogin(false); }
  };

  const doLogout = () => { setSession(null); saveWebNewSession(null); setUsername(''); setPassword(''); setCaptchaId(''); setCaptchaImg(''); setCaptchaAnswer(''); fetchCaptcha(); };

  const processFile = async (file: File) => {
    setLampiranError('');
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_MIME.includes(file.type) && !ALLOWED_EXTENSIONS.includes(ext)) { setLampiranError('Format tidak didukung. Gunakan JPG, JPEG, PNG, WEBP, atau PDF.'); return; }
    if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) { setLampiranError(`Ukuran file maksimum ${MAX_FILE_SIZE_MB} MB.`); return; }
    setLampiranFile(file); setResult(null);
    try { setLampiranPreview(await fileToDataUrl(file)); } catch { setLampiranPreview(''); }
  };
  const removeFile = () => { setLampiranFile(null); setLampiranPreview(''); setLampiranError(''); if (fileInputRef.current) fileInputRef.current.value = ''; if (editFileInputRef.current) editFileInputRef.current.value = ''; };
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; if (file) processFile(file); event.target.value = ''; };
  const handleFileDrop = (event: React.DragEvent<HTMLDivElement>) => { event.preventDefault(); setIsDraggingFile(false); const file = event.dataTransfer.files?.[0]; if (file) processFile(file); };

  const [editingId, setEditingId] = useState<string | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const createSnapshotRef = useRef<any>(null);
  const [existingLampiran, setExistingLampiran] = useState<{ lampiran: string; lampiranType?: string; filename?: string; filesize?: number | null; filetype?: string } | null>(null);
  const validationError = !session?.token ? 'Login web admin dulu (username/password + captcha).'
    : !selectedPegawai?.id ? 'Pegawai wajib dipilih.'
    : !tanggalMulai || !jamMulai ? 'Tanggal/jam mulai wajib diisi.'
    : !tanggalSelesai || !jamSelesai ? 'Tanggal/jam selesai wajib diisi.'
    : (!lampiranFile && !(editingId && existingLampiran?.lampiran)) ? 'Lampiran wajib dipilih.'
    : jenis === 'NON_TUPOKSI' && !uraianNonTupoksi.trim() ? 'Uraian non tupoksi wajib diisi.'
    : jenis === 'TUPOKSI' && !selectedTupoksi?.id ? 'Tupoksi wajib dipilih.'
    : jenis === 'TUPOKSI' && !indikatorKerja.trim() ? 'Indikator kerja / uraian tupoksi wajib dipilih.'
    : '';

  const submit = async () => {
    setIsConfirmOpen(false); setResult(null); setSubmitting(true);
    try {
      // Upload lampiran dulu (sama seperti web-new asli), nama file dinormalisasi. Saat edit, lampiran lama bisa dipertahankan.
      let up = existingLampiran && editingId && !lampiranFile ? { ...existingLampiran } : null;
      if (lampiranFile) {
        up = await uploadLampiranWebnew(session!.token, '/absensi/manual-tukin', lampiranFile, String((selectedPegawai || pegawai)?.nama || 'Pegawai'));
      }
      if (!up?.lampiran) throw new Error('Upload lampiran gagal: respons server tidak valid.');
      const payload: any = {
        idPegawai: String(selectedPegawai.id),
        tanggalMulai: `${tanggalMulai} ${jamMulai.length === 5 ? jamMulai + ':00' : jamMulai}`,
        tanggalSelesai: `${tanggalSelesai} ${jamSelesai.length === 5 ? jamSelesai + ':00' : jamSelesai}`,
        lampiran: up.lampiran,
        lampiranType: up.lampiranType || null,
        filename: up.filename || null,
        filesize: up.filesize || null,
        filetype: up.filetype || null,
      };
      if (jenis === 'NON_TUPOKSI') {
        payload.nonTupoksi = uraianNonTupoksi.trim();
        payload.deskrNonTupoksi = (deskrNonTupoksi.trim() || uraianNonTupoksi.trim());
      } else {
        const indicator = selectedIndikator?.raw || {};
        payload.idTupoksi = selectedTupoksi?.idTupoksi || selectedTupoksi?.legacyId || (selectedIndikator ? (indicator.idTupoksi ?? null) : String(selectedTupoksi.id));
        payload.indikatorKerja = indikatorKerja.trim();
        payload.rencanaAksi = rencanaAksi.trim() || null;
        payload.periodeId = ekinerjaRef?.periodeId || null;
        payload.skpId = ekinerjaRef?.skpId || null;
        payload.deskrTupoksi = deskrTupoksi.trim() || indikatorKerja.trim();
      }

      const resp = await webnewApi({ path: editingId ? `/absensi/manual-tukin/${editingId}` : '/absensi/manual-tukin', method: editingId ? 'PUT' : 'POST', payload, token: session!.token });
      if (resp?.success === false) throw new Error(resp?.message || resp?.error || (editingId ? 'Gagal memperbarui kendala produktivitas.' : 'Gagal menyimpan kendala produktivitas.'));
      setResult({ ok: true, message: resp?.message || (editingId ? 'Kendala produktivitas berhasil diperbarui.' : 'Kendala teknis produktivitas berhasil disimpan.'), detail: resp?.data || resp });
      if (editingId) { const snap = createSnapshotRef.current; if (snap) { setJenis(snap.jenis); setTanggalMulai(snap.tanggalMulai); setJamMulai(snap.jamMulai); setTanggalSelesai(snap.tanggalSelesai); setJamSelesai(snap.jamSelesai); setUraianNonTupoksi(snap.uraianNonTupoksi); setDeskrNonTupoksi(snap.deskrNonTupoksi); setSelectedTupoksi(snap.selectedTupoksi); setTupoksiQuery(snap.tupoksiQuery); setSelectedIndikator(snap.selectedIndikator); setIndikatorQuery(snap.indikatorQuery); setIndikatorKerja(snap.indikatorKerja); setRencanaAksi(snap.rencanaAksi); setDeskrTupoksi(snap.deskrTupoksi); setLampiranFile(snap.lampiranFile); setLampiranPreview(snap.lampiranPreview); setLampiranError(snap.lampiranError); createSnapshotRef.current = null; } setEditingId(null); setExistingLampiran(null); setIsEditModalOpen(false); }
    } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); }
      const msg = e.message || 'Gagal menyimpan kendala produktivitas.';
      setResult({ ok: false, message: /unauthorized|token|401|403/i.test(msg) ? `${msg} (sesi login mungkin habis, silakan login ulang)` : msg });
    } finally { setSubmitting(false); }
  };

  const [riwayat, setRiwayat] = useState<any[]>([]);
  const [loadingRiwayat, setLoadingRiwayat] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [riwayatError, setRiwayatError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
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
  const [previewLampiran, setPreviewLampiran] = useState<{ url: string; name: string; isImage: boolean } | null>(null);

  const fetchRiwayat = async (targetPage = 1) => {
    if (!session?.token) { setRiwayatError('Login web admin dulu untuk melihat riwayat.'); return; }
    setLoadingRiwayat(true); setRiwayatError('');
    try {
      const kode = (riwayatKodeInstansi || selectedPegawai?.kode_instansi || pegawai?.kode_instansi || '').trim();
      const params = buildWebNewListParams({ page: targetPage, pageSize: riwayatPageSize, sortBy: 'createdAt', sortType: 'desc', tanggal1: riwayatTanggal1, tanggal2: riwayatTanggal2, kodeInstansi: kode });
      const resp = await webnewApi({ path: '/absensi/manual-tukin', method: 'GET', params, token: session.token });
      const list = normalizeWebNewList(resp);
      setRiwayat(list.items);
      setRiwayatTotal(list.total);
      setRiwayatPage(list.page || targetPage);
    } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); } setRiwayatError(e.message || 'Gagal memuat riwayat.'); }
    finally { setLoadingRiwayat(false); }
  };

  const startEditRiwayat = (item: any) => {
    createSnapshotRef.current = { jenis, tanggalMulai, jamMulai, tanggalSelesai, jamSelesai, uraianNonTupoksi, deskrNonTupoksi, selectedTupoksi, tupoksiQuery, selectedIndikator, indikatorQuery, indikatorKerja, rencanaAksi, deskrTupoksi, lampiranFile, lampiranPreview, lampiranError };
    setEditingId(String(item.id)); setResult(null); setRiwayatError('');
    const t1 = String(item.tanggalMulai || item.tglMulai || '');
    const t2 = String(item.tanggalSelesai || item.tglSelesai || '');
    const p1 = t1.replace('T',' ').replace('Z','').split(' ');
    const p2 = t2.replace('T',' ').replace('Z','').split(' ');
    if (p1[0]) setTanggalMulai(p1[0].slice(0,10));
    if (p1[1]) setJamMulai(p1[1].slice(0,5));
    if (p2[0]) setTanggalSelesai(p2[0].slice(0,10));
    if (p2[1]) setJamSelesai(p2[1].slice(0,5));
    const isNon = !!(item.nonTupoksi || item.deskrNonTupoksi) && !item.idTupoksi;
    if (isNon) {
      setJenis('NON_TUPOKSI');
      setUraianNonTupoksi(String(item.nonTupoksi || ''));
      setDeskrNonTupoksi(String(item.deskrNonTupoksi || ''));
    } else {
      setJenis('TUPOKSI');
      const indikatorText = String(item.indikatorKerja || '');
      setIndikatorKerja(indikatorText);
      setRencanaAksi(String(item.rencanaAksi || ''));
      setDeskrTupoksi(String(item.deskrTupoksi || ''));
      const foundInd = ekinerjaIndicators.find((it) => it.indikator === indikatorText) || null;
      if (foundInd) {
        setSelectedIndikator(foundInd);
        const foundTup = tupoksiList.find((t: any) => t.id === (foundInd.rhkId || foundInd.rhk));
        if (foundTup) setSelectedTupoksi(foundTup);
        else setSelectedTupoksi({ id: foundInd.rhkId || foundInd.rhk, nama: foundInd.rhk || `Tupoksi #${item.idTupoksi}`, idTupoksi: foundInd.idTupoksi });
      } else {
        setSelectedIndikator(indikatorText ? { key: `saved-${item.id}`, id: String(item.id ?? 'saved'), indikator: indikatorText, rhkId: String(item.idTupoksi || ''), rhk: String(item.namaTupoksi || item.tupoksi?.nama || `Tupoksi #${item.idTupoksi || ''}`), raw: item } : null);
        if (item.idTupoksi) {
          const found = tupoksiList.find((t: any) => String(t.id) === String(item.idTupoksi));
          if (found) setSelectedTupoksi(found);
          else setSelectedTupoksi({ id: String(item.idTupoksi), nama: String(item.namaTupoksi || item.tupoksi?.nama || `Tupoksi #${item.idTupoksi}`), legacyId: String(item.idTupoksi) });
        } else if (indikatorText) {
          setSelectedTupoksi({ id: String(item.idTupoksi || item.namaTupoksi || 'saved'), nama: String(item.namaTupoksi || item.tupoksi?.nama || 'Tupoksi tersimpan') });
        }
      }
    }
    const lamp = item.lampiran || item.lampiranUrl || item.fileLampiran || '';
    setExistingLampiran(lamp ? { lampiran: String(lamp), lampiranType: item.lampiranType || item.filetype || '', filename: item.filename || '', filesize: item.filesize ?? null, filetype: item.filetype || item.lampiranType || '' } : null);
    removeFile();
    setIsEditModalOpen(true);
  };
  const cancelEdit = () => {
    const snap = createSnapshotRef.current;
    if (snap) { setJenis(snap.jenis); setTanggalMulai(snap.tanggalMulai); setJamMulai(snap.jamMulai); setTanggalSelesai(snap.tanggalSelesai); setJamSelesai(snap.jamSelesai); setUraianNonTupoksi(snap.uraianNonTupoksi); setDeskrNonTupoksi(snap.deskrNonTupoksi); setSelectedTupoksi(snap.selectedTupoksi); setTupoksiQuery(snap.tupoksiQuery); setSelectedIndikator(snap.selectedIndikator); setIndikatorQuery(snap.indikatorQuery); setIndikatorKerja(snap.indikatorKerja); setRencanaAksi(snap.rencanaAksi); setDeskrTupoksi(snap.deskrTupoksi); setLampiranFile(snap.lampiranFile); setLampiranPreview(snap.lampiranPreview); setLampiranError(snap.lampiranError); createSnapshotRef.current = null; }
    setEditingId(null); setExistingLampiran(null); setIsEditModalOpen(false); setResult(null);
  };

  const deleteRiwayat = async (id: string) => {
    if (!session?.token) return;
    setDeletingId(id);
    try {
      const resp = await webnewApi({ path: `/absensi/manual-tukin/${id}`, method: 'DELETE', token: session.token });
      if (resp?.success === false) throw new Error(resp?.message || resp?.error || 'Gagal menghapus.');
      setRiwayat(prev => prev.filter((x: any) => x.id !== id));
      setConfirmDeleteId(null);
    } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); } setRiwayatError(e.message || 'Gagal menghapus.'); }
    finally { setDeletingId(null); }
  };

  if (!pegawai) {
    return <ServerDataNotice message="Menu Kendala Produktivitas membutuhkan data pegawai dari server. Buka Beranda agar sesi server termuat, lalu coba buka menu ini lagi." />;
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
                        {(item.instansi || item.nama_instansi) && <span className="block text-[10px] text-slate-400 truncate">{item.instansi || item.nama_instansi}</span>}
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
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/30 p-4">
              <div className="flex items-center justify-between gap-3 mb-2">
                <div>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Referensi E-Kinerja Pegawai Terpilih</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Tupoksi & indikator diambil dari endpoint <span className="font-mono">manual-tukin/ekinerja</span> sesuai NIP {selectedPegawai?.nip || pegawai?.nip || '-'}.</p>
                </div>
                <button type="button" onClick={() => fetchEkinerja(String(selectedPegawai?.nip || pegawai?.nip || ''))} disabled={loadingEkinerja || !session?.token} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60">
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingEkinerja ? 'animate-spin' : ''}`} />
                  Muat
                </button>
              </div>
              {ekinerjaError && <p className="text-[11px] text-amber-600 mb-2">{ekinerjaError}</p>}
              {loadingEkinerja ? (
                <div className="text-xs text-slate-500 flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Memuat referensi e-kinerja...</div>
              ) : ekinerjaIndicators.length === 0 ? (
                <div className="text-[11px] text-slate-500">
                  {loadingMasterTupoksi
                    ? 'Memuat daftar tupoksi (fallback sesuai pegawai)...'
                    : masterTupoksiList.length > 0
                      ? `Referensi e-kinerja tidak tersedia. Menggunakan ${masterTupoksiList.length} tupoksi (fallback, dicoba sesuai pegawai/instansi). Indikator bisa diisi manual.`
                      : 'Belum ada referensi e-kinerja untuk NIP ini (atau belum dimuat).'}
                </div>
              ) : (
                <>
                  {(ekinerjaRef?.label || ekinerjaRef?.raw?.skp?.jabatan) && (
                    <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                      {ekinerjaRef?.label && <span className="rounded-md bg-sky-100 px-1.5 py-0.5 font-bold text-sky-700 dark:bg-sky-900/30 dark:text-sky-300">SKP {ekinerjaRef.label}</span>}
                      {ekinerjaRef?.raw?.skp?.jabatan && <span className="truncate">{String(ekinerjaRef.raw.skp.jabatan)}</span>}
                    </div>
                  )}
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                    {ekinerjaIndicators.slice(0, 20).map((it) => (
                      <button key={it.key} type="button" onClick={() => {
                        setJenis('TUPOKSI');
                        const group = tupoksiList.find((t: any) => t.id === (it.rhkId || it.rhk));
                        if (group) setSelectedTupoksi(group);
                        else setSelectedTupoksi({ id: it.rhkId || it.rhk, rhkId: it.rhkId, nama: it.rhk, idTupoksi: it.idTupoksi });
                        selectIndikator(it);
                        setResult(null);
                      }} className="w-full text-left p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-sky-300 hover:bg-sky-50/60 dark:hover:bg-sky-900/10 transition-colors">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex max-w-[75%] truncate px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300">{it.rhk}</span>
                          <span className="text-[10px] text-slate-400 shrink-0">Klik untuk isi form</span>
                        </div>
                        <div className="mt-1 text-xs font-semibold text-slate-800 dark:text-slate-100 line-clamp-2">{it.indikator}</div>
                        {it.target && <div className="mt-1 text-[10px] text-slate-500">Target: {it.target}</div>}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Jenis Kendala <span className="text-red-500">*</span></label>
              <Select value={jenis} onChange={(v) => setJenis(v as any)} options={JENIS_OPTIONS} placeholder="Pilih jenis" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <DatePicker label="Tanggal Mulai *" value={tanggalMulai} onChange={setTanggalMulai} />
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Jam Mulai <span className="text-red-500">*</span></label>
                <TimePicker value={jamMulai} onChange={setJamMulai} placeholder="Pilih jam" minuteStep={1} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <DatePicker label="Tanggal Selesai *" value={tanggalSelesai} onChange={setTanggalSelesai} />
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Jam Selesai <span className="text-red-500">*</span></label>
                <TimePicker value={jamSelesai} onChange={setJamSelesai} placeholder="Pilih jam" minuteStep={1} />
              </div>
            </div>

            {jenis === 'NON_TUPOKSI' ? (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Uraian Non Tupoksi <span className="text-red-500">*</span></label>
                  <input type="text" value={uraianNonTupoksi} onChange={(e) => setUraianNonTupoksi(e.target.value)} className="w-full px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 text-slate-900 dark:text-white" placeholder="Contoh: Kendala teknis aplikasi produktivitas" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Deskripsi / Keterangan</label>
                  <textarea rows={3} value={deskrNonTupoksi} onChange={(e) => setDeskrNonTupoksi(e.target.value)} className="w-full bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-xl px-4 py-3 text-sm resize-none text-slate-900 dark:text-white" placeholder="Detail kendala..." />
                </div>
              </>
            ) : (
              <>
                <div className="relative" ref={tupoksiRef}>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Tupoksi <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                    <input
                      value={selectedTupoksi ? selectedTupoksi.nama : tupoksiQuery}
                      onChange={(e) => { setTupoksiQuery(e.target.value); setSelectedTupoksi(null); setSelectedIndikator(null); setIndikatorKerja(''); setIndikatorQuery(''); setRencanaAksi(''); setShowTupoksiDropdown(true); }}
                      onFocus={() => setShowTupoksiDropdown(true)}
                      placeholder={(loadingEkinerja || loadingMasterTupoksi) ? 'Memuat tupoksi...' : !session?.token ? 'Login web admin dulu' : tupoksiList.length === 0 ? 'Ketik/cari tupoksi (atau muat ulang referensi)...' : 'Cari dan pilih tupoksi pegawai...'}
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl pl-9 pr-10 py-2.5 text-sm font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                    />
                    {(selectedTupoksi || tupoksiQuery) && <button type="button" onClick={() => { setSelectedTupoksi(null); setTupoksiQuery(''); setSelectedIndikator(null); setIndikatorKerja(''); setIndikatorQuery(''); setRencanaAksi(''); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500"><X className="w-4 h-4" /></button>}
                  </div>
                  {showTupoksiDropdown && !selectedTupoksi && (
                    <div className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50">
                      {loadingEkinerja ? <div className="p-3 text-center text-slate-400 text-xs flex items-center justify-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Memuat tupoksi...</div>
                      : tupoksiList.length === 0 ? <div className="p-3 text-center text-slate-400 text-xs">Belum ada tupoksi pegawai. Pastikan login web admin dan data e-kinerja pegawai tersedia.</div>
                      : (() => {
                        const q = tupoksiQuery.trim().toLowerCase();
                        const filtered = tupoksiList.filter((t: any) => !q || String(t.nama).toLowerCase().includes(q) || String(t.id).toLowerCase().includes(q)).slice(0, 30);
                        return filtered.length === 0 ? <div className="p-3 text-center text-slate-400 text-xs">Tupoksi tidak ditemukan untuk pegawai ini.</div> : filtered.map((t: any) => (
                          <button key={t.id} type="button" onClick={() => selectTupoksi(t)} className="w-full text-left px-3 py-2.5 hover:bg-sky-50 dark:hover:bg-sky-900/20 transition-colors border-b border-slate-100 dark:border-slate-700/50 last:border-0">
                            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">{t.nama}</span>
                            <span className="block text-[10px] text-slate-400 mt-0.5">{t.indicators.length} indikator kinerja</span>
                          </button>
                        ));
                      })()}
                    </div>
                  )}
                  {selectedTupoksi && <p className="text-[11px] text-emerald-600 mt-1.5 font-medium">Tupoksi dipilih: {selectedTupoksi.nama}</p>}
                </div>
                <div className="relative" ref={indikatorRef}>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Indikator Kerja / Uraian Tupoksi <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                    <input
                      value={selectedIndikator ? selectedIndikator.indikator : (indikatorKerja || indikatorQuery)}
                      onChange={(e) => {
                        const v = e.target.value;
                        setIndikatorQuery(v);
                        setIndikatorKerja(v);
                        setSelectedIndikator(null);
                        setRencanaAksi('');
                        if (indikatorList.length > 0) setShowIndikatorDropdown(true);
                      }}
                      onFocus={() => { if (indikatorList.length > 0) setShowIndikatorDropdown(true); }}
                      disabled={!selectedTupoksi}
                      placeholder={loadingEkinerja ? 'Memuat indikator kerja...' : !selectedTupoksi ? 'Pilih tupoksi terlebih dahulu' : indikatorList.length === 0 ? 'Ketik indikator kerja / uraian tupoksi...' : 'Cari dan pilih indikator kerja pegawai...'}
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl pl-9 pr-10 py-2.5 text-sm font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                    {(selectedIndikator || indikatorKerja || indikatorQuery) && <button type="button" onClick={() => { setSelectedIndikator(null); setIndikatorKerja(''); setIndikatorQuery(''); setRencanaAksi(''); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500"><X className="w-4 h-4" /></button>}
                  </div>
                  {showIndikatorDropdown && !selectedIndikator && selectedTupoksi && indikatorList.length > 0 && (
                    <div className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50">
                      {(() => {
                        const q = (indikatorQuery || indikatorKerja).trim().toLowerCase();
                        const filtered = indikatorList.filter((it) => !q || it.indikator.toLowerCase().includes(q)).slice(0, 30);
                        return filtered.length === 0 ? <div className="p-3 text-center text-slate-400 text-xs">Indikator tidak ditemukan. Anda bisa ketik manual.</div> : filtered.map((it) => (
                          <button key={it.key} type="button" onClick={() => selectIndikator(it)} className="w-full text-left px-3 py-2.5 hover:bg-sky-50 dark:hover:bg-sky-900/20 transition-colors border-b border-slate-100 dark:border-slate-700/50 last:border-0">
                            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">{it.indikator}</span>
                            {it.target && <span className="block text-[10px] text-slate-400 mt-0.5">Target: {it.target}</span>}
                          </button>
                        ));
                      })()}
                    </div>
                  )}
                  {selectedIndikator && <p className="text-[11px] text-slate-500 mt-1.5">{selectedIndikator.rhk}{selectedIndikator.target ? ` · Target: ${selectedIndikator.target}` : ''}</p>}
                  {!selectedIndikator && selectedTupoksi && indikatorList.length === 0 && !loadingEkinerja && (
                    <p className="text-[11px] text-amber-600 mt-1.5">Indikator e-kinerja tidak tersedia, isi manual.</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Deskripsi Tupoksi</label>
                  <textarea rows={3} value={deskrTupoksi} onChange={(e) => setDeskrTupoksi(e.target.value)} className="w-full bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-xl px-4 py-3 text-sm resize-none text-slate-900 dark:text-white" placeholder="Detail pekerjaan/kendala..." />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Lampiran <span className="text-red-500">*</span></label>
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
                <div role="button" tabIndex={0} onClick={() => fileInputRef.current?.click()} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') fileInputRef.current?.click(); }} onDragEnter={event => { event.preventDefault(); setIsDraggingFile(true); }} onDragOver={event => { event.preventDefault(); setIsDraggingFile(true); }} onDragLeave={event => { event.preventDefault(); if (!event.currentTarget.contains(event.relatedTarget as Node)) setIsDraggingFile(false); }} onDrop={handleFileDrop} className={`group cursor-pointer rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-all ${isDraggingFile ? 'border-sky-500 bg-sky-50 dark:border-sky-400 dark:bg-sky-950/30' : 'border-slate-300 bg-slate-50/70 hover:border-sky-400 hover:bg-sky-50/60 dark:border-slate-600 dark:bg-slate-900/40 dark:hover:border-sky-500 dark:hover:bg-sky-950/20'}`}>
                  <div className={`mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full transition-colors ${isDraggingFile ? 'bg-sky-600 text-white' : 'bg-sky-100 text-sky-600 group-hover:bg-sky-600 group-hover:text-white dark:bg-sky-950/60 dark:text-sky-400'}`}><UploadCloud className="h-5 w-5" /></div>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Tarik dan lepas file di sini</p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">atau klik untuk memilih dari perangkat</p>
                  <p className="mt-3 text-[10px] font-medium text-slate-400 dark:text-slate-500">Format: JPG, JPEG, PNG, WEBP, PDF · Maks. {MAX_FILE_SIZE_MB} MB</p>
                </div>
              )}
              <input ref={fileInputRef} type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" onChange={handleFileChange} className="hidden" />
              {lampiranError && <p className="mt-2 text-xs font-medium text-red-500">{lampiranError}</p>}
            </div>
            {result && (
              <div className={`p-4 rounded-xl border text-sm ${result.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-900/20 dark:border-emerald-800 dark:text-emerald-300' : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-900/20 dark:border-rose-800 dark:text-rose-300'}`}>
                <div className="flex items-start gap-2">
                  {result.ok ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />}
                  <div className="min-w-0">
                    <div className="font-semibold">{result.message}</div>
                    {result.ok && result.detail && (
                      <div className="mt-1.5 text-xs opacity-90 space-y-0.5">
                        {result.detail.id && <div className="break-all">ID: {result.detail.id}</div>}
                        {(result.detail.tanggalMulai || result.detail.tanggalSelesai) && <div>{String(result.detail.tanggalMulai || '').replace('T',' ').replace('Z','')} s/d {String(result.detail.tanggalSelesai || '').replace('T',' ').replace('Z','')}</div>}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            <button type="button" disabled={submitting} onClick={() => { if (validationError) { setResult({ ok: false, message: validationError }); return; } setResult(null); setIsConfirmOpen(true); }} className="w-full bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 shadow-sm transition-colors">
              {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
              {submitting ? 'Mengirim...' : 'Kirim Kendala Produktivitas'}
            </button>
          </div>
        </div>
      </div>

      <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-700">
        <div className="flex flex-col gap-3 mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Riwayat Kendala Produktivitas</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">Tarik data kendala produktivitas berdasarkan rentang tanggal & instansi pegawai.</p>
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
                        <input
                          value={(() => { const found = opdList.find(o => o.kode === riwayatKodeInstansi); return showOpdRiwayatDropdown ? searchOpdRiwayat : (found ? found.nama : (riwayatKodeInstansi || '')); })()}
                          onChange={(e) => { setSearchOpdRiwayat(e.target.value); setShowOpdRiwayatDropdown(true); }}
                          onFocus={() => { setShowOpdRiwayatDropdown(true); setSearchOpdRiwayat(''); }}
                          placeholder="Cari/pilih instansi..."
                          className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl pl-9 pr-10 py-2.5 text-sm font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                        />
                        {riwayatKodeInstansi && (
                          <button type="button" onClick={() => { setRiwayatKodeInstansi(''); setSearchOpdRiwayat(''); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500"><X className="w-4 h-4" /></button>
                        )}
                      </div>
                      {showOpdRiwayatDropdown && (
                        <div className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50">
                          {(() => {
                            const q = searchOpdRiwayat.trim().toLowerCase();
                            const filtered = opdList.filter(o => !q || o.nama.toLowerCase().includes(q) || o.kode.toLowerCase().includes(q)).slice(0, 30);
                            return filtered.length === 0 ? <div className="p-3 text-center text-slate-400 text-xs">Instansi tidak ditemukan.</div> : filtered.map(opd => (
                              <button key={opd.kode} type="button" onClick={() => { setRiwayatKodeInstansi(opd.kode); setSearchOpdRiwayat(''); setShowOpdRiwayatDropdown(false); }} className={`w-full text-left px-3 py-2.5 hover:bg-sky-50 dark:hover:bg-sky-900/20 transition-colors border-b border-slate-100 dark:border-slate-700/50 last:border-0 ${riwayatKodeInstansi === opd.kode ? 'bg-sky-50 dark:bg-sky-900/20' : ''}`}>
                                <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">{opd.nama}</span>
                                <span className="block text-[10px] text-slate-400 mt-0.5">{opd.kode}</span>
                              </button>
                            ));
                          })()}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="w-full px-3.5 py-2.5 bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
                      {(() => { const found = opdList.find(o => o.kode === riwayatKodeInstansi); return found ? found.nama : (riwayatKodeInstansi || (pegawai?.nama_instansi || pegawai?.instansi || 'Instansi akun sendiri')); })()}
                    </div>
                  )}
                </div>
                <button type="button" onClick={() => fetchRiwayat(1)} disabled={loadingRiwayat} aria-label="Tarik Riwayat" title="Tarik Riwayat" className="inline-flex items-center justify-center px-3 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 transition-colors h-11 w-11 shrink-0">
                  {loadingRiwayat ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
        </div>
        {riwayatError && <div className="mb-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">{riwayatError}</div>}
        <div className="space-y-2">
          {riwayat.length === 0 && !loadingRiwayat ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-sm text-slate-500 text-center">Belum ada data. Klik "Tarik Riwayat".</div>
          ) : riwayat.map((item: any) => {
            const lampiranUrl = resolveWebnewLampiranUrl(item.lampiran || item.lampiranUrl || item.fileLampiran);
            return (
            <div key={item.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">{item.namaPegawai || item.nama || '-'} <span className="text-slate-400 font-normal">({item.nip || '-'})</span></div>
                <div className="text-[11px] text-slate-500 mt-0.5">{String(item.tglMulai || item.tanggalMulai || '').replace('T',' ').replace('Z','')} s/d {String(item.tglSelesai || item.tanggalSelesai || '').replace('T',' ').replace('Z','')}</div>
                <div className="text-[11px] text-slate-500 mt-0.5 truncate">{item.nonTupoksi || item.deskrNonTupoksi || item.deskrTupoksi || item.keterangan || '-'}</div>
                {lampiranUrl && (
                  <button type="button" onClick={() => setPreviewLampiran({ url: buildWebnewFileProxyUrl(lampiranUrl, session?.token), name: String(item.filename || item.namaPegawai || item.nama || 'Lampiran'), isImage: isImageLampiran(item) })} className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300">
                    <FileText className="w-3.5 h-3.5" /> Lihat Lampiran
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {confirmDeleteId === item.id ? (
                  <>
                    <button type="button" onClick={() => deleteRiwayat(item.id)} disabled={deletingId === item.id} className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-60">{deletingId === item.id ? 'Menghapus...' : 'Ya, Hapus'}</button>
                    <button type="button" onClick={() => setConfirmDeleteId(null)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200">Batal</button>
                  </>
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
                <div><span className="text-[13px] font-bold text-[var(--app-fg)]">Edit Kendala Produktivitas</span><p className="text-[11px] text-slate-500 mt-0.5">Perbarui data kendala produktivitas.</p></div>
                <button type="button" aria-label="Tutup" onClick={cancelEdit} className="grid size-8 place-items-center rounded-lg text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)]"><X className="w-4 h-4" /></button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Jenis Kendala <span className="text-red-500">*</span></label>
                  <Select value={jenis} onChange={(v: any) => setJenis(v)} options={JENIS_OPTIONS} placeholder="Pilih jenis" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <DatePicker label="Tanggal Mulai *" value={tanggalMulai} onChange={setTanggalMulai} />
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Jam Mulai <span className="text-red-500">*</span></label>
                    <TimePicker value={jamMulai} onChange={setJamMulai} placeholder="Pilih jam" minuteStep={1} />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <DatePicker label="Tanggal Selesai *" value={tanggalSelesai} onChange={setTanggalSelesai} />
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Jam Selesai <span className="text-red-500">*</span></label>
                    <TimePicker value={jamSelesai} onChange={setJamSelesai} placeholder="Pilih jam" minuteStep={1} />
                  </div>
                </div>
                {jenis === 'NON_TUPOKSI' ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Uraian Non Tupoksi <span className="text-red-500">*</span></label>
                    <textarea rows={3} value={uraianNonTupoksi} onChange={(e) => setUraianNonTupoksi(e.target.value)} className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-4 py-3 text-sm font-semibold resize-none focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 text-slate-900 dark:text-white" placeholder="Jelaskan kendala non tupoksi..." />
                  </div>
                ) : (
                  <>
                    <div className="relative" ref={tupoksiEditRef}>
                      <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Tupoksi <span className="text-red-500">*</span></label>
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                        <input value={selectedTupoksi ? (selectedTupoksi.nama || selectedTupoksi.tupoksi || '') : tupoksiQuery} onChange={(e) => { setTupoksiQuery(e.target.value); setSelectedTupoksi(null); setSelectedIndikator(null); setIndikatorKerja(''); setIndikatorQuery(''); setRencanaAksi(''); setShowTupoksiDropdown(true); }} onFocus={() => setShowTupoksiDropdown(true)} placeholder={(loadingEkinerja || loadingMasterTupoksi) ? 'Memuat tupoksi...' : 'Cari tupoksi pegawai...'} className="w-full pl-9 pr-10 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500" />
                        {(selectedTupoksi || tupoksiQuery) && <button type="button" onClick={() => { setSelectedTupoksi(null); setTupoksiQuery(''); setSelectedIndikator(null); setIndikatorKerja(''); setIndikatorQuery(''); setRencanaAksi(''); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500"><X className="w-4 h-4" /></button>}
                      </div>
                      {showTupoksiDropdown && !selectedTupoksi && (
                        <div className="absolute left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50">
                          {loadingEkinerja ? <div className="p-3 text-center text-slate-400 text-xs flex items-center justify-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Memuat tupoksi...</div>
                          : tupoksiList.length === 0 ? <div className="p-3 text-center text-slate-400 text-xs">Belum ada tupoksi pegawai.</div>
                          : tupoksiList.filter((x: any) => { const q = tupoksiQuery.trim().toLowerCase(); if (!q) return true; return String(x.nama || '').toLowerCase().includes(q) || String(x.id).toLowerCase().includes(q); }).slice(0, 30).map((x: any) => (
                            <button key={x.id} type="button" onClick={() => selectTupoksi(x)} className="w-full text-left px-3 py-2.5 hover:bg-sky-50 dark:hover:bg-sky-900/20 transition-colors border-b border-slate-100 dark:border-slate-700/50 last:border-0"><span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">{x.nama}</span><span className="block text-[10px] text-slate-400 mt-0.5">{x.indicators.length} indikator kinerja</span></button>
                          ))}
                        </div>
                      )}
                      {selectedTupoksi && <p className="text-[11px] text-emerald-600 mt-1.5 font-medium">Tupoksi dipilih: {selectedTupoksi.nama}</p>}
                    </div>
                    <div className="relative" ref={indikatorEditRef}>
                      <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Indikator Kerja / Uraian Tupoksi <span className="text-red-500">*</span></label>
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                        <input
                          value={selectedIndikator ? selectedIndikator.indikator : (indikatorKerja || indikatorQuery)}
                          onChange={(e) => {
                            const v = e.target.value;
                            setIndikatorQuery(v);
                            setIndikatorKerja(v);
                            setSelectedIndikator(null);
                            setRencanaAksi('');
                            if (indikatorList.length > 0) setShowIndikatorDropdown(true);
                          }}
                          onFocus={() => { if (indikatorList.length > 0) setShowIndikatorDropdown(true); }}
                          disabled={!selectedTupoksi}
                          placeholder={loadingEkinerja ? 'Memuat indikator kerja...' : !selectedTupoksi ? 'Pilih tupoksi terlebih dahulu' : indikatorList.length === 0 ? 'Ketik indikator kerja / uraian tupoksi...' : 'Cari dan pilih indikator kerja pegawai...'}
                          className="w-full pl-9 pr-10 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 disabled:opacity-60 disabled:cursor-not-allowed"
                        />
                        {(selectedIndikator || indikatorKerja || indikatorQuery) && <button type="button" onClick={() => { setSelectedIndikator(null); setIndikatorKerja(''); setIndikatorQuery(''); setRencanaAksi(''); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500"><X className="w-4 h-4" /></button>}
                      </div>
                      {showIndikatorDropdown && !selectedIndikator && selectedTupoksi && indikatorList.length > 0 && (
                        <div className="absolute left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50">
                          {(() => {
                            const q = (indikatorQuery || indikatorKerja).trim().toLowerCase();
                            const filtered = indikatorList.filter((it) => !q || it.indikator.toLowerCase().includes(q)).slice(0, 30);
                            return filtered.length === 0 ? <div className="p-3 text-center text-slate-400 text-xs">Indikator tidak ditemukan. Anda bisa ketik manual.</div> : filtered.map((it) => (
                              <button key={it.key} type="button" onClick={() => selectIndikator(it)} className="w-full text-left px-3 py-2.5 hover:bg-sky-50 dark:hover:bg-sky-900/20 transition-colors border-b border-slate-100 dark:border-slate-700/50 last:border-0"><span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">{it.indikator}</span>{it.target && <span className="block text-[10px] text-slate-400 mt-0.5">Target: {it.target}</span>}</button>
                            ));
                          })()}
                        </div>
                      )}
                      {selectedIndikator && <p className="text-[11px] text-slate-500 mt-1.5">{selectedIndikator.rhk}{selectedIndikator.target ? ` · Target: ${selectedIndikator.target}` : ''}</p>}
                      {!selectedIndikator && selectedTupoksi && indikatorList.length === 0 && !loadingEkinerja && (
                        <p className="text-[11px] text-amber-600 mt-1.5">Indikator e-kinerja tidak tersedia, isi manual.</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Deskripsi Tupoksi</label>
                      <textarea rows={3} value={deskrTupoksi} onChange={(e) => setDeskrTupoksi(e.target.value)} className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-4 py-3 text-sm font-semibold resize-none focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 text-slate-900 dark:text-white" placeholder="Deskripsi tupoksi..." />
                    </div>
                  </>
                )}
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Lampiran <span className="text-red-500">*</span></label>
                  {!lampiranFile && existingLampiran?.lampiran && (() => { const url = resolveWebnewLampiranUrl(existingLampiran.lampiran); return url ? <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2"><span className="text-[11px] text-slate-600 dark:text-slate-300 truncate">Lampiran lama tersedia (tetap dipakai jika tidak ganti file).</span><button type="button" onClick={() => setPreviewLampiran({ url: buildWebnewFileProxyUrl(url, session?.token), name: existingLampiran.filename || 'Lampiran lama', isImage: isImageLampiran(existingLampiran) })} className="text-[11px] font-semibold text-sky-600 hover:text-sky-700 shrink-0">Lihat</button></div> : null; })()}
                  {lampiranFile ? (
                    <div className="flex items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50/70 p-3 dark:border-sky-900/50 dark:bg-sky-950/20"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-sky-600 shadow-sm dark:bg-slate-800 dark:text-sky-400 overflow-hidden">{lampiranPreview && lampiranFile.type.startsWith('image/') ? <img src={lampiranPreview} alt="" className="w-full h-full object-cover" /> : <FileText className="h-5 w-5" />}</div><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">{lampiranFile.name}</p><p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{formatFileSize(lampiranFile.size)} · Siap dilampirkan</p></div><button type="button" onClick={removeFile} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800"><X className="h-4 w-4" /></button></div>
                  ) : (
                    <div role="button" tabIndex={0} onClick={() => editFileInputRef.current?.click()} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); editFileInputRef.current?.click(); } }} onDragOver={(e) => { e.preventDefault(); setIsDraggingFile(true); }} onDragLeave={(e) => { e.preventDefault(); setIsDraggingFile(false); }} onDrop={handleFileDrop} className={`cursor-pointer rounded-2xl border border-dashed px-4 py-6 text-center transition-all ${isDraggingFile ? 'border-sky-400 bg-sky-50/80 dark:border-sky-500 dark:bg-sky-950/20' : 'border-slate-300 bg-slate-50/80 hover:border-sky-300 hover:bg-sky-50/50 dark:border-slate-600 dark:bg-slate-900/40 dark:hover:border-sky-700 dark:hover:bg-sky-950/10'}`}><div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-sky-600 shadow-sm dark:bg-slate-800 dark:text-sky-400"><UploadCloud className="h-5 w-5" /></div><p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-100">Tarik dan lepas file di sini</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">atau klik untuk memilih dari perangkat</p><p className="mt-3 text-[11px] font-medium text-slate-400 dark:text-slate-500">JPG, JPEG, PNG, WEBP, atau PDF · Maksimal {MAX_FILE_SIZE_MB} MB</p></div>
                  )}
                  <input ref={editFileInputRef} type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={handleFileChange} />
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
                <span className="text-[13px] font-bold text-[var(--app-fg)]">Konfirmasi Kendala Produktivitas</span>
                <button type="button" aria-label="Tutup" onClick={() => setIsConfirmOpen(false)} className="grid size-7 place-items-center rounded-lg text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)]"><X className="w-3.5 h-3.5" /></button>
              </div>
              <div className="space-y-1 px-4 py-3.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <p className="font-semibold text-[var(--app-fg)]">{activePegawai?.nama} ({activePegawai?.nip})</p>
                <p>{tanggalMulai} {jamMulai} s/d {tanggalSelesai} {jamSelesai}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Jenis: {jenis === 'NON_TUPOKSI' ? 'Non Tupoksi' : 'Tupoksi'}</p>
                {jenis === 'TUPOKSI' && selectedTupoksi?.nama && <p className="text-[11px] text-slate-500 dark:text-slate-400">Tupoksi: {selectedTupoksi.nama}</p>}
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{jenis === 'NON_TUPOKSI' ? (uraianNonTupoksi || '-') : (indikatorKerja || deskrTupoksi || '-')}</p>
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-[var(--app-border)] bg-slate-50/60 px-4 py-3 dark:bg-slate-900/20">
                <button type="button" onClick={() => setIsConfirmOpen(false)} className="h-9 rounded-lg border border-[var(--app-border)] bg-[var(--app-card)] text-xs font-semibold text-[var(--app-fg)] transition-colors hover:bg-[var(--app-accent)]">Batal</button>
                <button type="button" onClick={submit} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-xs font-semibold text-white transition-all"><Check className="w-3.5 h-3.5" /> Ya, Kirim</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
