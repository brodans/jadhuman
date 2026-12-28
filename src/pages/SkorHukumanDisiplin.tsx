import { useState, useEffect, useRef, useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Check, CheckCircle2, Loader2, RefreshCw, Search, X } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { useBackButton } from '../hooks/useBackButton';
import ServerDataNotice from '../components/ServerDataNotice';
import WebNewAdminLoginCard from '../components/WebNewAdminLoginCard';
import { loadWebNewSession, saveWebNewSession, webnewApi, type WebNewSession } from '../lib/webnewApi';
import { loadOpdList, type OPD } from '../data/opd';

type Row = { key: string; idPegawai?: string; nip: string; nama: string; scores: Record<string, number | null>; rawByYear: Record<string, any> };
const YEAR_COUNT = 10;
function yearRange(startYear: number) { return Array.from({ length: YEAR_COUNT }, (_, i) => String(startYear + i)); }
function extractList(resp: any): any[] { const d = resp?.data ?? resp; if (Array.isArray(d)) return d; if (Array.isArray(d?.data)) return d.data; if (Array.isArray(d?.items)) return d.items; if (Array.isArray(d?.rows)) return d.rows; if (Array.isArray(d?.result)) return d.result; if (Array.isArray(resp?.items)) return resp.items; return []; }
function extractTotal(resp: any): number | null { const d = resp?.data ?? resp; const cands = [d?.total, d?.totalData, d?.totalItems, d?.totalCount, d?.count, d?.meta?.total, resp?.total]; for (const c of cands) { const n = Number(c); if (Number.isFinite(n) && n >= 0) return n; } return null; }
function normalizeRows(items: any[], years: string[]): Row[] {
  const map = new Map<string, Row>();
  for (const item of items) {
    const nip = String(item?.nip || item?.pegawai?.nip || item?.user?.nip || item?.nipPegawai || '').trim();
    const nama = String(item?.nama || item?.namaPegawai || item?.pegawai?.nama || item?.user?.name || item?.user?.nama || item?.pegawaiNama || '').trim();
    const idPegawai = String(item?.idPegawai || item?.pegawaiId || item?.pegawai?.id || item?.userId || item?.user?.id || '').trim();
    const key = idPegawai || nip || nama || Math.random().toString(36).slice(2);
    if (!map.has(key)) map.set(key, { key, idPegawai: idPegawai || undefined, nip, nama, scores: {}, rawByYear: {} });
    const row = map.get(key)!;
    if (!row.nama && nama) row.nama = nama;
    if (!row.nip && nip) row.nip = nip;
    const tahun = item?.tahun ?? item?.year;
    if (tahun !== undefined && tahun !== null && String(tahun) !== '') {
      const y = String(tahun);
      const nilaiRaw = item?.nilai ?? item?.skor ?? item?.score ?? item?.value;
      const nilai = nilaiRaw === null || nilaiRaw === undefined || nilaiRaw === '' ? null : Number(nilaiRaw);
      row.scores[y] = Number.isFinite(nilai as number) ? (nilai as number) : null;
      row.rawByYear[y] = item;
    }
    const embedded = item?.skorPerTahun || item?.skorHukuman || item?.scores || item?.nilaiPerTahun;
    if (embedded && typeof embedded === 'object' && !Array.isArray(embedded)) {
      for (const [yk, yv] of Object.entries(embedded)) {
        if (!/^\d{4}$/.test(yk)) continue;
        const n = yv === null || yv === undefined || yv === '' ? null : Number((yv as any)?.nilai ?? (yv as any)?.skor ?? yv);
        row.scores[yk] = Number.isFinite(n as number) ? (n as number) : null;
        if (yv && typeof yv === 'object') row.rawByYear[yk] = yv;
      }
    }
    for (const y of years) { if (!(y in row.scores)) row.scores[y] = row.scores[y] ?? null; }
  }
  return Array.from(map.values());
}

export default function SkorHukumanDisiplin() {
  const { pegawai, userRole, tabPermissions } = useAppContext();
  const canSearchPegawai = userRole === 'admin' || tabPermissions.allowSearchSkorHukumanDisiplin || tabPermissions.allowSearchPegawai;

  const [session, setSession] = useState<WebNewSession | null>(() => loadWebNewSession());
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [captchaId, setCaptchaId] = useState('');
  const [captchaImg, setCaptchaImg] = useState<string>('');
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [loadingCaptcha, setLoadingCaptcha] = useState(false);
  const [loadingLogin, setLoadingLogin] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [opdList, setOpdList] = useState<OPD[]>([]);
  const [selectedInstansi, setSelectedInstansi] = useState('');
  const [searchOpd, setSearchOpd] = useState('');
  const [showOpdDropdown, setShowOpdDropdown] = useState(false);
  const opdRef = useRef<HTMLDivElement>(null);

  const [tahunMulai, setTahunMulai] = useState(() => String(new Date().getFullYear()));
  const years = useMemo(() => yearRange(Number(tahunMulai) || new Date().getFullYear()), [tahunMulai]);

  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState<number | null>(null);

  const [editing, setEditing] = useState<{ row: Row; year: string } | null>(null);
  const [editNilai, setEditNilai] = useState('');
  const [editJenis, setEditJenis] = useState('');
  const [editKeterangan, setEditKeterangan] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useBackButton(() => { setEditing(null); return true; }, !!editing);

  useEffect(() => { loadOpdList().then(setOpdList).catch(() => {}); }, []);
  useEffect(() => { const own = String(pegawai?.kode_instansi || session?.kodeInstansi || '').trim(); if (own) setSelectedInstansi(prev => prev || own); }, [pegawai?.kode_instansi, session?.kodeInstansi]);
  useEffect(() => { const close = (e: MouseEvent) => { if (opdRef.current && !opdRef.current.contains(e.target as Node)) setShowOpdDropdown(false); }; document.addEventListener('mousedown', close); return () => document.removeEventListener('mousedown', close); }, []);

  const fetchCaptcha = async () => { setLoadingCaptcha(true); setLoginError(''); setCaptchaAnswer(''); try { const cap = await webnewApi({ path: '/user/captcha', method: 'GET' }); const data = cap?.data || cap; const id = data?.captchaId || data?.id; if (!id) throw new Error('Captcha ID tidak ditemukan.'); const img = await webnewApi({ path: `/user/captcha/image/${id}`, method: 'GET' }); if (!img?.base64) throw new Error('Gambar captcha gagal dimuat.'); setCaptchaId(id); setCaptchaImg(`data:${img.contentType || 'image/png'};base64,${img.base64}`); } catch (e: any) { if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); } setLoginError(e?.message || 'Gagal memuat captcha. Periksa koneksi internet/sinyal.'); setCaptchaId(''); setCaptchaImg(''); } finally { setLoadingCaptcha(false); } };
  useEffect(() => { if (!session) fetchCaptcha(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const doLogin = async () => { if (!username.trim() || !password) { setLoginError('Username dan password wajib diisi.'); return; } if (!captchaId || !captchaAnswer.trim()) { setLoginError('Captcha wajib diisi.'); return; } setLoadingLogin(true); setLoginError(''); try { const body = await webnewApi({ path: '/user/login', method: 'POST', payload: { username: username.trim(), password, captchaId, captchaAnswer: captchaAnswer.trim() } }); const token = body?.token?.accessToken || body?.token?.token || body?.token || body?.accessToken || body?.data?.token?.accessToken || body?.data?.token; const user = body?.user || body?.data?.user || {}; const finalToken = typeof token === 'string' ? token : (token?.accessToken || token?.token); if (!finalToken) throw new Error(body?.message || 'Login gagal: token tidak ditemukan.'); const s: any = { token: finalToken, username: user?.username || username.trim(), fullname: user?.fullname || user?.nama || username.trim(), roleName: user?.role?.name || 'Admin', kodeInstansi: user?.kodeInstansi || null }; setSession(s); saveWebNewSession(s); setCaptchaAnswer(''); setLoginError(''); } catch (e: any) { const isNetwork = e?.code === 'WEBNEW_NETWORK' || e?.code === 'WEBNEW_TIMEOUT'; setLoginError(e?.message || (isNetwork ? 'Tidak ada koneksi internet/sinyal. Periksa jaringan lalu coba lagi.' : 'Username, password, atau captcha salah.')); if (!isNetwork) fetchCaptcha(); } finally { setLoadingLogin(false); } };
  const doLogout = () => { setSession(null); saveWebNewSession(null); setUsername(''); setPassword(''); setCaptchaId(''); setCaptchaImg(''); setCaptchaAnswer(''); fetchCaptcha(); };

  const fetchRows = async (targetPage = page) => {
    if (!session?.token) { setError('Login web admin dulu untuk melihat data.'); return; }
    const kode = (selectedInstansi || pegawai?.kode_instansi || '').trim();
    if (!kode) { setError('Pilih instansi terlebih dahulu.'); return; }
    setLoading(true); setError('');
    try {
      const params: any = { tahun: tahunMulai, kodeInstansi: kode, pageNumber: targetPage, pageSize };
      const resp = await webnewApi({ path: '/absensi/skor-hukuman', method: 'GET', params, token: session.token });
      const items = extractList(resp);
      setRows(normalizeRows(items, years));
      setTotal(extractTotal(resp));
      setPage(targetPage);
    } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); }
      setError(e.message || 'Gagal memuat skor hukuman disiplin.');
    } finally { setLoading(false); }
  };

  useEffect(() => { if (session?.token && selectedInstansi) fetchRows(1); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [session?.token, selectedInstansi, tahunMulai, pageSize]);

  const openEdit = (row: Row, year: string) => {
    setEditing({ row, year });
    const v = row.scores[year];
    const existing = row.rawByYear[year] || {};
    setEditNilai(v === null || v === undefined ? '' : String(v));
    setEditJenis(String(existing.jenisHukuman || existing.jenis_hukuman || existing.namaHukuman || existing.hukuman || ''));
    setEditKeterangan(String(existing.keterangan || ''));
    setSaveMsg(null);
  };

  const saveEdit = async () => {
    if (!session?.token || !editing) return;
    const val = Number(editNilai);
    if (!Number.isFinite(val) || val < 0 || val > 100) { setSaveMsg({ ok: false, text: 'Nilai harus 0-100.' }); return; }
    setSaving(true); setSaveMsg(null);
    try {
      const existing = editing.row.rawByYear[editing.year];
      const payload: any = {
        idPegawai: editing.row.idPegawai || existing?.idPegawai || existing?.pegawaiId,
        nip: editing.row.nip || undefined,
        tahun: Number(editing.year),
        nilai: val,
        jenisHukuman: editJenis.trim() || undefined,
        keterangan: editKeterangan.trim() || undefined,
      };
      const id = existing?.id;
      const resp = await webnewApi({ path: id ? `/absensi/skor-hukuman/${id}` : '/absensi/skor-hukuman', method: id ? 'PUT' : 'POST', payload, token: session.token });
      if (resp?.success === false) throw new Error(resp?.message || resp?.error || 'Gagal menyimpan skor hukuman disiplin.');
      setSaveMsg({ ok: true, text: 'Skor hukuman disiplin berhasil disimpan.' });
      setRows(prev => prev.map(r => r.key === editing.row.key ? { ...r, scores: { ...r.scores, [editing.year]: val }, rawByYear: { ...r.rawByYear, [editing.year]: { ...(r.rawByYear[editing.year] || {}), ...(resp?.data || {}), id: (resp?.data?.id || r.rawByYear[editing.year]?.id), nilai: val, tahun: Number(editing.year), jenisHukuman: editJenis.trim(), keterangan: editKeterangan.trim() } } } : r));
      setTimeout(() => setEditing(null), 500);
    } catch (e: any) {
      if (e?.code === 'WEBNEW_AUTH') { setSession(null); saveWebNewSession(null); }
      setSaveMsg({ ok: false, text: e.message || 'Gagal menyimpan skor hukuman disiplin.' });
    } finally { setSaving(false); }
  };

  if (!pegawai) return <ServerDataNotice message="Menu Skor Hukuman Disiplin membutuhkan data pegawai dari server. Buka Beranda agar sesi server termuat, lalu coba buka menu ini lagi." />;

  const totalPages = total !== null ? Math.max(1, Math.ceil(total / pageSize)) : null;
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = total !== null ? Math.min(page * pageSize, total) : (page - 1) * pageSize + rows.length;

  return (
    <div className="w-full mx-auto bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-700 relative z-20">
      <div className="w-full space-y-5">
        <div className="max-w-xl">
          <WebNewAdminLoginCard session={session} username={username} password={password} captchaAnswer={captchaAnswer} captchaImg={captchaImg} loadingCaptcha={loadingCaptcha} loadingLogin={loadingLogin} loginError={loginError} onUsernameChange={setUsername} onPasswordChange={setPassword} onCaptchaAnswerChange={setCaptchaAnswer} onRefreshCaptcha={fetchCaptcha} onLogin={doLogin} onLogout={doLogout} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_180px_auto] gap-3 items-end">
          <div className="relative min-w-0" ref={opdRef}>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Instansi</label>
            {canSearchPegawai ? (
              <>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                  <input value={(() => { const found = opdList.find(o => o.kode === selectedInstansi); return showOpdDropdown ? searchOpd : (found ? found.nama : (selectedInstansi || '')); })()} onChange={(e) => { setSearchOpd(e.target.value); setShowOpdDropdown(true); }} onFocus={() => { setShowOpdDropdown(true); setSearchOpd(''); }} placeholder="Cari/pilih instansi..." className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl pl-9 pr-10 py-2.5 text-sm font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500" />
                  {selectedInstansi && <button type="button" onClick={() => { setSelectedInstansi(''); setSearchOpd(''); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500"><X className="w-4 h-4" /></button>}
                </div>
                {showOpdDropdown && (
                  <div className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50">
                    {(() => { const q = searchOpd.trim().toLowerCase(); const filtered = opdList.filter(o => !q || o.nama.toLowerCase().includes(q) || o.kode.toLowerCase().includes(q)).slice(0, 30); return filtered.length === 0 ? <div className="p-3 text-center text-slate-400 text-xs">Instansi tidak ditemukan.</div> : filtered.map(opd => (<button key={opd.kode} type="button" onClick={() => { setSelectedInstansi(opd.kode); setSearchOpd(''); setShowOpdDropdown(false); }} className={`w-full text-left px-3 py-2.5 hover:bg-sky-50 dark:hover:bg-sky-900/20 transition-colors border-b border-slate-100 dark:border-slate-700/50 last:border-0 ${selectedInstansi === opd.kode ? 'bg-sky-50 dark:bg-sky-900/20' : ''}`}><span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">{opd.nama}</span><span className="block text-[10px] text-slate-400 mt-0.5">{opd.kode}</span></button>)); })()}
                  </div>
                )}
              </>
            ) : (
              <div className="w-full px-3.5 py-2.5 bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">{(() => { const found = opdList.find(o => o.kode === selectedInstansi); return found ? found.nama : (selectedInstansi || (pegawai?.nama_instansi || pegawai?.instansi || 'Instansi akun sendiri')); })()}</div>
            )}
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Tahun Awal</label>
            <input type="number" min={2000} max={2100} value={tahunMulai} onChange={(e) => setTahunMulai(e.target.value)} className="w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500" />
          </div>
          <button type="button" onClick={() => fetchRows(1)} disabled={loading} aria-label="Tarik Data" title="Tarik Data" className="inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 transition-colors h-11 shrink-0">{loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}<span className="hidden sm:inline">{loading ? 'Memuat...' : 'Tarik Data'}</span></button>
        </div>

        {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /><span>{error}</span></div>}
        {saveMsg && saveMsg.ok && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium flex items-start gap-2"><CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /><span>{saveMsg.text}</span></div>}

        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
          <table className="min-w-[980px] w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-900/50 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-3 py-3 text-left font-bold border-b border-slate-200 dark:border-slate-700 w-14">No.</th>
                <th className="px-3 py-3 text-left font-bold border-b border-slate-200 dark:border-slate-700 min-w-[260px]">Pegawai</th>
                {years.map(y => <th key={y} className="px-3 py-3 text-center font-bold border-b border-slate-200 dark:border-slate-700 w-20">{y}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && !loading ? (
                <tr><td colSpan={2 + years.length} className="px-4 py-8 text-center text-slate-500">Belum ada data. Pilih instansi lalu klik "Tarik Data".</td></tr>
              ) : rows.map((row, idx) => (
                <tr key={row.key} className="odd:bg-white even:bg-slate-50/60 dark:odd:bg-slate-800 dark:even:bg-slate-800/60">
                  <td className="px-3 py-3 border-b border-slate-100 dark:border-slate-700/70 text-slate-500 align-top">{(page - 1) * pageSize + idx + 1}.</td>
                  <td className="px-3 py-3 border-b border-slate-100 dark:border-slate-700/70 align-top">
                    <div className="font-semibold text-slate-800 dark:text-slate-100 uppercase leading-snug">{row.nama || '-'}</div>
                    <div className="text-xs text-slate-500 mt-1">{row.nip || '-'}</div>
                  </td>
                  {years.map(y => {
                    const v = row.scores[y];
                    return (
                      <td key={y} className="px-2 py-2 border-b border-slate-100 dark:border-slate-700/70 text-center align-middle">
                        <button type="button" onClick={() => openEdit(row, y)} className={`min-w-[44px] px-2 py-1.5 rounded-lg text-sm font-semibold transition-colors ${v === null || v === undefined ? 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700' : 'text-slate-800 dark:text-slate-100 hover:bg-sky-50 dark:hover:bg-sky-900/20'}`} title="Klik untuk isi/ubah skor">
                          {v === null || v === undefined ? '0' : v}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <span className="text-xs sm:text-sm">Tampilkan</span>
            <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }} className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm font-semibold">
              {[10, 20, 50].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
            <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">dari {total ?? rows.length} data</span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap sm:justify-end">
            <button type="button" disabled={page <= 1 || loading} onClick={() => fetchRows(page - 1)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50">Prev</button>
            {(() => { const tp = totalPages || Math.max(1, page + (rows.length === pageSize ? 1 : 0)); const pages: number[] = []; const start = Math.max(1, Math.min(page - 2, tp - 4)); const end = Math.min(tp, start + 4); for (let i = start; i <= end; i++) pages.push(i); return pages.map(p => (<button key={p} type="button" onClick={() => fetchRows(p)} className={`h-9 min-w-[36px] px-2 rounded-lg border text-xs sm:text-sm font-semibold ${p === page ? 'bg-sky-100 border-sky-300 text-sky-700 dark:bg-sky-900/30 dark:border-sky-700 dark:text-sky-300' : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800'}`}>{p}</button>)); })()}
            <button type="button" disabled={loading || (totalPages ? page >= totalPages : rows.length < pageSize)} onClick={() => fetchRows(page + 1)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-600 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50">Next</button>
          </div>
        </div>
        <div className="text-[11px] text-slate-400">Menampilkan {from}-{to} data. Klik angka skor pada tabel untuk mengisi/mengubah.</div>
      </div>

      <AnimatePresence>
        {editing && (
          <div className="modal-layer fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-slate-950/50 backdrop-blur-[3px]" onClick={() => setEditing(null)} />
            <motion.div initial={{ opacity: 0, scale: 0.97, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97, y: 8 }} className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-[var(--app-border)] bg-[var(--app-card)] shadow-[0_18px_44px_-14px_rgba(3,55,102,0.4)]">
              <div className="flex items-center justify-between border-b border-[var(--app-border)] px-4 py-3">
                <div><span className="text-[13px] font-bold text-[var(--app-fg)]">Input Skor Hukuman Disiplin</span><p className="text-[11px] text-slate-500 mt-0.5">Tahun {editing.year}</p></div>
                <button type="button" aria-label="Tutup" onClick={() => setEditing(null)} className="grid size-8 place-items-center rounded-lg text-[var(--app-muted-fg)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-primary)]"><X className="w-4 h-4" /></button>
              </div>
              <div className="p-4 space-y-4">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700">
                  <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">{editing.row.nama || '-'}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{editing.row.nip || '-'}</div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Nilai / Skor (0-100) <span className="text-red-500">*</span></label>
                  <input type="number" min={0} max={100} step="0.01" value={editNilai} onChange={(e) => setEditNilai(e.target.value)} className="w-full px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 text-slate-900 dark:text-white" placeholder="Contoh: 0" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Jenis Hukuman</label>
                  <input value={editJenis} onChange={(e) => setEditJenis(e.target.value)} className="w-full px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 text-slate-900 dark:text-white" placeholder="Contoh: Teguran Lisan" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5">Keterangan</label>
                  <textarea rows={2} value={editKeterangan} onChange={(e) => setEditKeterangan(e.target.value)} className="w-full px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 text-slate-900 dark:text-white resize-none" placeholder="Keterangan (opsional)" />
                </div>
                {saveMsg && <div className={`p-3 rounded-xl border text-xs font-medium ${saveMsg.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>{saveMsg.text}</div>}
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-[var(--app-border)] bg-slate-50/60 px-4 py-3 dark:bg-slate-900/20">
                <button type="button" onClick={() => setEditing(null)} className="h-10 rounded-lg border border-[var(--app-border)] bg-[var(--app-card)] text-xs font-semibold text-[var(--app-fg)] transition-colors hover:bg-[var(--app-accent)]">Batal</button>
                <button type="button" disabled={saving} onClick={() => void saveEdit()} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-xs font-semibold text-white transition-all">{saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}{saving ? 'Menyimpan...' : 'Simpan'}</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
