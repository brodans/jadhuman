import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, CheckCircle2, Loader2, RefreshCw, Search, Send, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import WebNewAdminLoginCard from '../components/WebNewAdminLoginCard';
import ServerDataNotice from '../components/ServerDataNotice';
import Select from '../components/ui/Select';
import { useAppContext } from '../context/AppContext';
import { usePegawaiSearch } from '../hooks/usePegawaiSearch';
import { loadPegawaiSearchList } from '../lib/pegawaiData';
import { useBackButton } from '../hooks/useBackButton';
import { loadWebNewSession, saveWebNewSession, webnewApi } from '../lib/webnewApi';
import { normalizeWebNewList, buildWebNewListParams } from '../lib/webnewList';
import WebNewPagination from '../components/WebNewPagination';
import { loadOpdList, type OPD } from '../data/opd';

const BULAN_OPTIONS = [
  { value: '', label: 'Semua / Tidak ditentukan' },
  { value: '1', label: 'Januari' }, { value: '2', label: 'Februari' }, { value: '3', label: 'Maret' },
  { value: '4', label: 'April' }, { value: '5', label: 'Mei' }, { value: '6', label: 'Juni' },
  { value: '7', label: 'Juli' }, { value: '8', label: 'Agustus' }, { value: '9', label: 'September' },
  { value: '10', label: 'Oktober' }, { value: '11', label: 'November' }, { value: '12', label: 'Desember' },
];

function currentYear() { return new Date().getFullYear(); }
function yearOptions() { const y = currentYear(); return Array.from({ length: 7 }, (_, i) => String(y - 3 + i)).map(v => ({ value: v, label: v })); }

export default function SkorHukumanDisiplin() {
  const { pegawai, userRole, tabPermissions } = useAppContext();
  const canSearchPegawai = userRole === 'admin' || tabPermissions.allowSearchSkorHukumanDisiplin || tabPermissions.allowSearchPegawai;
  const [pegawaiList, setPegawaiList] = useState<any[]>([]);
  const [session, setSession] = useState(() => loadWebNewSession());
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [captchaId, setCaptchaId] = useState(''); const [captchaImg, setCaptchaImg] = useState(''); const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [loadingCaptcha, setLoadingCaptcha] = useState(false); const [loadingLogin, setLoadingLogin] = useState(false); const [loginError, setLoginError] = useState('');

  const [tahun, setTahun] = useState(String(currentYear()));
  const [bulan, setBulan] = useState('');
  const [jenisHukuman, setJenisHukuman] = useState('');
  const [nilai, setNilai] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string; detail?: any } | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  useBackButton(() => { setIsConfirmOpen(false); return true; }, isConfirmOpen);

  const [opdList, setOpdList] = useState<OPD[]>([]);
  const [riwayatKodeInstansi, setRiwayatKodeInstansi] = useState('');
  const [searchOpdRiwayat, setSearchOpdRiwayat] = useState('');
  const [showOpdRiwayatDropdown, setShowOpdRiwayatDropdown] = useState(false);
  const opdRiwayatRef = useRef<HTMLDivElement>(null);
  const [riwayat, setRiwayat] = useState<any[]>([]);
  const [loadingRiwayat, setLoadingRiwayat] = useState(false);
  const [riwayatError, setRiwayatError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const createSnapshotRef = useRef<any>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [riwayatPage, setRiwayatPage] = useState(1);
  const [riwayatPageSize] = useState(20);
  const [riwayatTotal, setRiwayatTotal] = useState<number | null>(null);

  useEffect(() => { let mounted = true; (async () => { try { const data = await loadPegawaiSearchList(); if (mounted) setPegawaiList(Array.isArray(data) ? data : []); } catch {} })(); return () => { mounted = false; }; }, []);
  useEffect(() => { loadOpdList().then(setOpdList).catch(() => {}); }, []);
  const { selectedPegawai, setSelectedPegawai, searchPegawai, setSearchPegawai, showPegawaiDropdown, setShowPegawaiDropdown, pegawaiDropdownRef, filteredPegawai } = usePegawaiSearch(pegawaiList, { maxResults: 50 });
  useEffect(() => { if (!selectedPegawai && pegawai?.id) { setSelectedPegawai({ id: pegawai.id, nip: pegawai.nip, nama: pegawai.nama, kode_instansi: pegawai.kode_instansi, instansi: pegawai.instansi || pegawai.nama_instansi, unor: pegawai.unor, nama_instansi: pegawai.nama_instansi }); } }, [pegawai, selectedPegawai, setSelectedPegawai]);
  useEffect(() => { const ownKode = String(selectedPegawai?.kode_instansi || pegawai?.kode_instansi || session?.kodeInstansi || '').trim(); if (ownKode) setRiwayatKodeInstansi(prev => prev || ownKode); }, [selectedPegawai?.kode_instansi, pegawai?.kode_instansi, session?.kodeInstansi]);
  useEffect(() => { const close = (e: MouseEvent) => { if (opdRiwayatRef.current && !opdRiwayatRef.current.contains(e.target as Node)) setShowOpdRiwayatDropdown(false); }; document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close); }, []);

  const fetchCaptcha = async () => { setLoadingCaptcha(true); setLoginError(''); setCaptchaAnswer(''); try { const cap = await webnewApi({ path: '/user/captcha', method: 'GET' }); const data = cap?.data || cap; const id = data?.captchaId || data?.id; if (!id) throw new Error('Captcha ID tidak ditemukan.'); const img = await webnewApi({ path: `/user/captcha/image/${id}`, method: 'GET' }); if (!img?.base64) throw new Error('Gambar captcha gagal dimuat.'); setCaptchaId(id); setCaptchaImg(`data:${img.contentType || 'image/png'};base64,${img.base64}`); } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); } setLoginError(e.message || 'Gagal memuat captcha.'); setCaptchaId(''); setCaptchaImg(''); } finally { setLoadingCaptcha(false); } };
  useEffect(() => { if (!session) fetchCaptcha(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const doLogin = async () => { if (!username.trim() || !password) { setLoginError('Username dan password wajib diisi.'); return; } if (!captchaId || !captchaAnswer.trim()) { setLoginError('Captcha wajib diisi.'); return; } setLoadingLogin(true); setLoginError(''); try { const body = await webnewApi({ path: '/user/login', method: 'POST', payload: { username: username.trim(), password, captchaId, captchaAnswer: captchaAnswer.trim() } }); const token = body?.token?.accessToken || body?.token?.token || body?.token || body?.accessToken || body?.data?.token?.accessToken || body?.data?.token; const user = body?.user || body?.data?.user || {}; const finalToken = typeof token === 'string' ? token : (token?.accessToken || token?.token); if (!finalToken) throw new Error(body?.message || 'Login gagal: token tidak ditemukan.'); const s: any = { token: finalToken, username: user?.username || username.trim(), fullname: user?.fullname || user?.nama || username.trim(), roleName: user?.role?.name || 'Admin', kodeInstansi: user?.kodeInstansi || null }; setSession(s); saveWebNewSession(s); setCaptchaAnswer(''); setLoginError(''); } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); } setLoginError(e.message || 'Login gagal.'); fetchCaptcha(); } finally { setLoadingLogin(false); } };
  const doLogout = () => { setSession(null); saveWebNewSession(null); setUsername(''); setPassword(''); setCaptchaId(''); setCaptchaImg(''); setCaptchaAnswer(''); fetchCaptcha(); };

  const validationError = !session?.token ? 'Login web admin dulu (username/password + captcha).'
    : !selectedPegawai?.id ? 'Pegawai wajib dipilih.'
    : !tahun ? 'Tahun wajib diisi.'
    : nilai === '' || Number.isNaN(Number(nilai)) ? 'Nilai/skor hukuman wajib diisi (angka).'
    : (Number(nilai) < 0 || Number(nilai) > 100) ? 'Nilai/skor harus 0–100.' : '';

  const submit = async () => {
    setIsConfirmOpen(false); setResult(null); setSubmitting(true);
    try {
      const payload: any = {
        idPegawai: String(selectedPegawai.id),
        userId: String(selectedPegawai.id),
        tahun: Number(tahun),
        jenisHukuman: jenisHukuman.trim() || null,
        jenis_hukuman: jenisHukuman.trim() || null,
        nilai: Number(nilai),
        skor: Number(nilai),
        keterangan: keterangan.trim() || null,
        kodeInstansi: String(selectedPegawai?.kode_instansi || pegawai?.kode_instansi || riwayatKodeInstansi || '').trim() || undefined,
      };
      if (bulan) { payload.bulan = Number(bulan); }
      const resp = await webnewApi({ path: editingId ? `/absensi/skor-hukuman/${editingId}` : '/absensi/skor-hukuman', method: editingId ? 'PUT' : 'POST', payload, token: session!.token });
      if (resp?.success === false) throw new Error(resp?.message || resp?.error || (editingId ? 'Gagal memperbarui skor hukuman disiplin.' : 'Gagal menyimpan skor hukuman disiplin.'));
      setResult({ ok: true, message: resp?.message || (editingId ? 'Skor hukuman disiplin berhasil diperbarui.' : 'Skor hukuman disiplin berhasil disimpan.'), detail: resp?.data || resp });
      if (editingId) { const snap = createSnapshotRef.current; if (snap) { setTahun(snap.tahun); setBulan(snap.bulan); setJenisHukuman(snap.jenisHukuman); setNilai(snap.nilai); setKeterangan(snap.keterangan); createSnapshotRef.current = null; } setEditingId(null); setIsEditModalOpen(false); }
      await fetchRiwayat();
    } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); }
      const msg = e.message || 'Gagal menyimpan skor hukuman disiplin.';
      setResult({ ok: false, message: /unauthorized|token|401|403/i.test(msg) ? `${msg} (sesi login mungkin habis, silakan login ulang)` : msg });
    } finally { setSubmitting(false); }
  };

  const fetchRiwayat = async (targetPage = 1) => {
    if (!session?.token) { setRiwayatError('Login web admin dulu untuk melihat riwayat.'); return; }
    setLoadingRiwayat(true); setRiwayatError('');
    try {
      const kode = (riwayatKodeInstansi || selectedPegawai?.kode_instansi || pegawai?.kode_instansi || '').trim();
      const extra: any = { tahun };
      if (bulan) extra.bulan = bulan;
      const params = buildWebNewListParams({ page: targetPage, pageSize: riwayatPageSize, sortBy: 'tahun', sortType: 'desc', kodeInstansi: kode, extra });
      const resp = await webnewApi({ path: '/absensi/skor-hukuman', method: 'GET', params, token: session.token });
      const list = normalizeWebNewList(resp);
      setRiwayat(list.items);
      setRiwayatTotal(list.total);
      setRiwayatPage(list.page || targetPage);
    } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); } setRiwayatError(e.message || 'Gagal memuat riwayat skor hukuman disiplin.'); }
    finally { setLoadingRiwayat(false); }
  };

  const startEdit = (item: any) => {
    createSnapshotRef.current = { tahun, bulan, jenisHukuman, nilai, keterangan };
    setEditingId(String(item.id)); setResult(null); setRiwayatError('');
    if (item.tahun) setTahun(String(item.tahun));
    if (item.bulan !== undefined && item.bulan !== null) setBulan(String(item.bulan));
    setJenisHukuman(String(item.jenisHukuman || item.jenis_hukuman || item.namaHukuman || item.hukuman || ''));
    if (item.nilai !== undefined && item.nilai !== null) setNilai(String(item.nilai));
    else if (item.skor !== undefined && item.skor !== null) setNilai(String(item.skor));
    setKeterangan(String(item.keterangan || ''));
    setIsEditModalOpen(true);
  };
  const cancelEdit = () => {
    const snap = createSnapshotRef.current;
    if (snap) { setTahun(snap.tahun); setBulan(snap.bulan); setJenisHukuman(snap.jenisHukuman); setNilai(snap.nilai); setKeterangan(snap.keterangan); createSnapshotRef.current = null; }
    setEditingId(null); setIsEditModalOpen(false); setResult(null);
  };
  const deleteRiwayat = async (id: string) => {
    if (!session?.token) return; setDeletingId(id);
    try { const resp = await webnewApi({ path: `/absensi/skor-hukuman/${id}`, method: 'DELETE', token: session.token }); if (resp?.success === false) throw new Error(resp?.message || resp?.error || 'Gagal menghapus.'); setRiwayat(prev => prev.filter((x: any) => x.id !== id)); setConfirmDeleteId(null); } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); } setRiwayatError(e.message || 'Gagal menghapus.'); } finally { setDeletingId(null); }
  };

  if (!pegawai) return <ServerDataNotice message="Menu Skor Hukuman Disiplin membutuhkan data pegawai dari server. Buka Beranda agar sesi server termuat, lalu coba buka menu ini lagi." />;
  const activePegawai = selectedPegawai || pegawai;

  return (
    <div className="w-full mx-auto bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700 relative z-20">
      <div className="w-full space-y-5">
        {canSearchPegawai ? (
          <div className="p-4 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-200/60 dark:border-slate-700/50 relative z-30">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div><p className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Pegawai</p><p className="text-sm font-bold text-slate-800 dark:text-slate-200">{selectedPegawai ? selectedPegawai.nama : pegawai.nama}</p><p className="text-xs text-slate-500">NIP: {selectedPegawai ? selectedPegawai.nip : pegawai.nip}</p></div>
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
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            <div className="p-4 rounded-2xl border border-sky-200 bg-sky-50 dark:bg-sky-900/10 dark:border-sky-800/40 text-xs text-sky-800 dark:text-sky-300 space-y-1.5 h-full">
              <div className="font-bold">Panduan</div>
              <div>• Pilih pegawai, periode, isi jenis hukuman dan nilai/skor, lalu simpan.</div>
              <div>• Riwayat bisa ditarik per instansi/periode, lalu diedit atau dihapus.</div>
            </div>

            <WebNewAdminLoginCard session={session} username={username} password={password} captchaAnswer={captchaAnswer} captchaImg={captchaImg} loadingCaptcha={loadingCaptcha} loadingLogin={loadingLogin} loginError={loginError} onUsernameChange={setUsername} onPasswordChange={setPassword} onCaptchaAnswerChange={setCaptchaAnswer} onRefreshCaptcha={fetchCaptcha} onLogin={doLogin} onLogout={doLogout} />
          </div>

          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Tahun <span className="text-red-500">*</span></label>
                <Select value={tahun} onChange={setTahun} options={yearOptions()} placeholder="Pilih tahun" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Bulan (opsional)</label>
                <Select value={bulan} onChange={setBulan} options={BULAN_OPTIONS} placeholder="Pilih bulan" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Nilai / Skor (0–100) <span className="text-red-500">*</span></label>
                <input type="number" min={0} max={100} step="0.01" value={nilai} onChange={(e) => setNilai(e.target.value)} className="w-full px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 text-slate-900 dark:text-white" placeholder="Contoh: 0" />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Jenis Hukuman</label>
                <input type="text" value={jenisHukuman} onChange={(e) => setJenisHukuman(e.target.value)} className="w-full px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 text-slate-900 dark:text-white" placeholder="Contoh: Teguran Lisan / Ringan / ..." />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Keterangan</label>
                <input type="text" value={keterangan} onChange={(e) => setKeterangan(e.target.value)} className="w-full px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 text-slate-900 dark:text-white" placeholder="Keterangan (opsional)..." />
              </div>
            </div>
            {result && (<div className={`p-4 rounded-xl border text-sm ${result.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-900/20 dark:border-emerald-800 dark:text-emerald-300' : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-900/20 dark:border-rose-800 dark:text-rose-300'}`}><div className="flex items-start gap-2">{result.ok ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />}<div className="min-w-0"><div className="font-semibold">{result.message}</div></div></div></div>)}

            <button type="button" disabled={submitting} onClick={() => { if (validationError) { setResult({ ok: false, message: validationError }); return; } setResult(null); setIsConfirmOpen(true); }} className="w-full bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 shadow-sm transition-colors">
              {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
              {submitting ? 'Mengirim...' : 'Simpan Skor Hukuman Disiplin'}
            </button>
          </div>
        </div>
      </div>

      <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-700">
        <div className="flex flex-col gap-3 mb-4">
          <div><h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Riwayat Skor Hukuman Disiplin</h3><p className="text-[11px] text-slate-500 mt-0.5">Tarik data skor hukuman disiplin per periode dan instansi.</p></div>
          <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-3 items-end">
            <div className="relative" ref={opdRiwayatRef}>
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
                <div className="w-full px-3.5 py-2.5 bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200">{(() => { const found = opdList.find(o => o.kode === riwayatKodeInstansi); return found ? found.nama : (riwayatKodeInstansi || (pegawai?.nama_instansi || pegawai?.instansi || 'Instansi akun sendiri')); })()}</div>
              )}
            </div>
            <button type="button" onClick={() => fetchRiwayat(1)} disabled={loadingRiwayat} className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 transition-colors h-11">{loadingRiwayat ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}{loadingRiwayat ? 'Memuat...' : 'Tarik Riwayat'}</button>
          </div>
        </div>
        {riwayatError && <div className="mb-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">{riwayatError}</div>}
        <div className="space-y-2">
          {riwayat.length === 0 && !loadingRiwayat ? <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-sm text-slate-500 text-center">Belum ada data. Klik "Tarik Riwayat".</div> : riwayat.map((item: any) => (
            <div key={item.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">{item.namaPegawai || item.nama || '-'} <span className="text-slate-400 font-normal">({item.nip || '-'})</span></div>
                <div className="text-[11px] text-slate-500 mt-0.5">Periode: {item.bulan ? `${item.bulan}/` : ''}{item.tahun || '-'} • Nilai: <span className="font-semibold text-slate-700 dark:text-slate-200">{item.nilai ?? item.skor ?? '-'}</span>{(item.jenisHukuman || item.jenis_hukuman || item.namaHukuman) ? ` • ${item.jenisHukuman || item.jenis_hukuman || item.namaHukuman}` : ''}</div>
                {item.keterangan && <div className="text-[11px] text-slate-500 mt-0.5 truncate">{item.keterangan}</div>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {confirmDeleteId === item.id ? (<><button type="button" onClick={() => deleteRiwayat(item.id)} disabled={deletingId === item.id} className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-60">{deletingId === item.id ? 'Menghapus...' : 'Ya, Hapus'}</button><button type="button" onClick={() => setConfirmDeleteId(null)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold text-slate-700 dark:text-slate-200">Batal</button></>) : (<><button type="button" onClick={() => startEdit(item)} className="px-3 py-2 rounded-lg border border-sky-200 text-sky-700 hover:bg-sky-50 dark:border-sky-800 dark:text-sky-300 dark:hover:bg-sky-900/20 text-xs font-semibold transition-colors">Edit</button><button type="button" onClick={() => setConfirmDeleteId(item.id)} className="px-3 py-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:hover:bg-rose-900/20 text-xs font-semibold transition-colors">Hapus</button></>)}
              </div>
            </div>
          ))}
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
              <div className="flex items-center justify-between border-b border-[var(--app-border)] px-4 py-3 shrink-0"><div><span className="text-[13px] font-bold text-[var(--app-fg)]">Edit Skor Hukuman Disiplin</span><p className="text-[11px] text-slate-500 mt-0.5">Perbarui data skor hukuman disiplin.</p></div><button type="button" aria-label="Tutup" onClick={cancelEdit} className="grid size-8 place-items-center rounded-lg text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)]"><X className="w-4 h-4" /></button></div>
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div><label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Tahun <span className="text-red-500">*</span></label><Select value={tahun} onChange={setTahun} options={yearOptions()} placeholder="Pilih tahun" /></div>
                  <div><label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Bulan (opsional)</label><Select value={bulan} onChange={setBulan} options={BULAN_OPTIONS} placeholder="Pilih bulan" /></div>
                  <div><label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Nilai / Skor (0–100) <span className="text-red-500">*</span></label><input type="number" min={0} max={100} step="0.01" value={nilai} onChange={(e) => setNilai(e.target.value)} className="w-full px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 text-slate-900 dark:text-white" /></div>
                </div>
                <div><label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Jenis Hukuman</label><input value={jenisHukuman} onChange={(e) => setJenisHukuman(e.target.value)} className="w-full px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 text-slate-900 dark:text-white" placeholder="Contoh: Teguran Lisan" /></div>
                <div><label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Keterangan</label><textarea rows={3} value={keterangan} onChange={(e) => setKeterangan(e.target.value)} className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-4 py-3 text-sm font-semibold resize-none focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 text-slate-900 dark:text-white" placeholder="Keterangan (opsional)..." /></div>
                {result && !result.ok && <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-medium">{result.message}</div>}
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-[var(--app-border)] bg-slate-50/60 px-4 py-3 dark:bg-slate-900/20 shrink-0"><button type="button" onClick={cancelEdit} className="h-10 rounded-lg border border-[var(--app-border)] bg-[var(--app-card)] text-xs font-semibold text-[var(--app-fg)] transition-colors hover:bg-[var(--app-accent)]">Batal</button><button type="button" disabled={submitting} onClick={() => { if (validationError) { setResult({ ok: false, message: validationError }); return; } void submit(); }} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-xs font-semibold text-white transition-all">{submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}{submitting ? 'Menyimpan...' : 'Simpan Perubahan'}</button></div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {isConfirmOpen && (
          <div className="modal-layer fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-slate-950/50 backdrop-blur-[3px]" onClick={() => setIsConfirmOpen(false)} />
            <motion.div initial={{ opacity: 0, scale: 0.97, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97, y: 8 }} className="relative z-10 w-full max-w-sm overflow-hidden rounded-2xl border border-[var(--app-border)] bg-[var(--app-card)] shadow-[0_18px_44px_-14px_rgba(3,55,102,0.4)]">
              <div className="flex items-center justify-between border-b border-[var(--app-border)] px-4 py-3"><span className="text-[13px] font-bold text-[var(--app-fg)]">Konfirmasi Skor Hukuman Disiplin</span><button type="button" aria-label="Tutup" onClick={() => setIsConfirmOpen(false)} className="grid size-7 place-items-center rounded-lg text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)]"><X className="w-3.5 h-3.5" /></button></div>
              <div className="space-y-1 px-4 py-3.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300"><p className="font-semibold text-[var(--app-fg)]">{activePegawai?.nama} ({activePegawai?.nip})</p><p>Periode: {bulan ? `${bulan}/` : ''}{tahun} • Nilai: {nilai}</p>{jenisHukuman && <p>Jenis: {jenisHukuman}</p>}</div>
              <div className="grid grid-cols-2 gap-2 border-t border-[var(--app-border)] bg-slate-50/60 px-4 py-3 dark:bg-slate-900/20"><button type="button" onClick={() => setIsConfirmOpen(false)} className="h-9 rounded-lg border border-[var(--app-border)] bg-[var(--app-card)] text-xs font-semibold text-[var(--app-fg)] transition-colors hover:bg-[var(--app-accent)]">Batal</button><button type="button" onClick={submit} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-xs font-semibold text-white transition-all"><Check className="w-3.5 h-3.5" /> Ya, Simpan</button></div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
