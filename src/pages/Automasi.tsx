import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot, Plus, Trash2, Pencil, Power, PowerOff, Image as ImageIcon,
  RefreshCw, CheckCircle2, XCircle, Save, X, Camera, Info, Activity, Play, KeyRound, Download,
} from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { sendRequest } from '../api';
import { loadPegawaiDatabase, toPegawaiSearchList } from '../lib/pegawaiData';
import {
  listAutomationAccounts, saveAutomationAccount, deleteAutomationAccount,
  listAutomationPresets, saveAutomationPreset, deleteAutomationPreset,
  listAutomationLocations, saveAutomationLocation, deleteAutomationLocation,
  listAutomationPhotos, saveAutomationPhoto, deleteAutomationPhoto,
  listAutomationLogs, clearAutomationLogs,
  getAutomationMeta, setSchedulerEnabled,
  formatHariAktif, tipeLabel, makeId,
  LABEL_HARI, URUTAN_HARI,
  type AutomationAccount, type AutomationPreset, type AutomationLocation,
  type AutomationStockPhoto, type AutomationLog, type HariKerja, type AutomationKind,
  type PresensiTipe, type ProduktifitasTipe,
} from '../lib/automation';

type TabKey = 'akun' | 'preset' | 'foto' | 'lokasi' | 'log';

const emptyAccount = (): Partial<AutomationAccount> => ({
  label: '', idPegawai: '', nip: '', nama: '', deviceId: '',
  latitude: '', longitude: '', idLokasi: '', kodeInstansi: '', kodeUnor: '',
  workMode: '1', versi: '2.0.0', bedgenumber: '', enabled: true,
});

function Badge({ children, tone = 'slate' }: { children: React.ReactNode; tone?: 'slate'|'emerald'|'amber'|'rose'|'blue'|'violet' }) {
  const cls: Record<string,string> = {
    slate: 'bg-slate-100 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300',
    emerald: 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    amber: 'bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300',
    rose: 'bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300',
    blue: 'bg-blue-100 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300',
    violet: 'bg-violet-100 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300',
  };
  return <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${cls[tone]}`}>{children}</span>;
}

function SectionCard({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700/60 shadow-sm p-6 sm:p-8 ${className}`}>{children}</div>;
}

function SmallBtn({ children, onClick, variant = 'ghost', disabled, title }: { children: React.ReactNode; onClick?: () => void; variant?: 'ghost'|'primary'|'danger'|'success'|'warning'; disabled?: boolean; title?: string }) {
  const base = 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all active:scale-95 disabled:opacity-40 disabled:pointer-events-none';
  const cls: Record<string,string> = {
    ghost: 'bg-slate-100 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700',
    primary: 'bg-blue-600 text-white hover:bg-blue-700 shadow-sm',
    danger: 'bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20',
    success: 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-500/20',
    warning: 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-500/20',
  };
  return <button type="button" title={title} onClick={onClick} disabled={disabled} className={`${base} ${cls[variant]}`}>{children}</button>;
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={value} onClick={() => onChange(!value)}
      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 ${value ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-600'}`}>
      <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-lg transition-transform duration-200 ${value ? 'translate-x-5' : 'translate-x-0'}`} />
    </button>
  );
}

export default function Automasi() {
  const { config } = useAppContext();
  const [tab, setTab] = useState<TabKey>('akun');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [accounts, setAccounts] = useState<AutomationAccount[]>([]);
  const [presets, setPresets] = useState<AutomationPreset[]>([]);
  const [locations, setLocations] = useState<AutomationLocation[]>([]);
  const [photos, setPhotos] = useState<AutomationStockPhoto[]>([]);
  const [logs, setLogs] = useState<AutomationLog[]>([]);
  const [meta, setMeta] = useState<{ schedulerEnabled: boolean; lastRunAt?: number; lastRunSummary?: string }>({ schedulerEnabled: true });
  const [cronSecret, setCronSecret] = useState(() => { try { return localStorage.getItem('jadhuman_automation_cron_secret') || ''; } catch { return ''; } });
  const [showRunNow, setShowRunNow] = useState(false);
  const [runNowBusy, setRunNowBusy] = useState(false);
  const [runNowDry, setRunNowDry] = useState(false);
  const [runNowForce, setRunNowForce] = useState(false);

  // Copy config from account to active accounts
  const [showCopyPanel, setShowCopyPanel] = useState(false);
  const [copySourceId, setCopySourceId] = useState('');
  const [copyTargets, setCopyTargets] = useState<'active' | 'all'>('active');
  const [copyDateFrom, setCopyDateFrom] = useState('');
  const [copyDateTo, setCopyDateTo] = useState('');
  const [copySelectedPhotoIds, setCopySelectedPhotoIds] = useState<string[]>([]);
  const [copySelectedProdPresetIds, setCopySelectedProdPresetIds] = useState<string[]>([]);
  const [copyIncludeAutoProd, setCopyIncludeAutoProd] = useState(true);
  const [copyBusy, setCopyBusy] = useState(false);

  // Account form
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [accountForm, setAccountForm] = useState<Partial<AutomationAccount>>(emptyAccount());
  const [showAccountForm, setShowAccountForm] = useState(false);

  // Pegawai picker for account form
  const [pegawaiSearch, setPegawaiSearch] = useState('');
  const [pegawaiOptions, setPegawaiOptions] = useState<any[]>([]);
  const [showPegawaiOptions, setShowPegawaiOptions] = useState(false);
  const pegawaiPickerRef = useRef<HTMLDivElement>(null);
  const pegawaiFullDbRef = useRef<any[]>([]);

  // Preset form
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [showPresetForm, setShowPresetForm] = useState(false);
  const [presetKind, setPresetKind] = useState<AutomationKind>('presensi');
  const [presetForm, setPresetForm] = useState<any>({
    accountId: '', nama: '', tipe: 'datang', jamMulai: '07:00', jamSelesai: '09:00',
    hariAktif: [1,2,3,4,5] as HariKerja[], aktif: true,
    lokasiIds: [] as string[], stockFotoIds: [] as string[],
    prodTipe: 'mulai_tupoksi' as ProduktifitasTipe, idTupoksi: '', namaTupoksi: '', tugas: '', keterangan: '',
    autoProduktifitas: [] as any[],
  });

  // Location form
  const [locForm, setLocForm] = useState({ accountId: '', nama: '', latitude: '', longitude: '' });
  const [showLocForm, setShowLocForm] = useState(false);

  // Tupoksi for produktifitas preset
  const [tupoksiOptions, setTupoksiOptions] = useState<any[]>([]);
  const [loadingTupoksi, setLoadingTupoksi] = useState(false);

  // Photo
  const photoInputRef = useRef<HTMLInputElement>(null);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [a, p, l, ph, lg, m] = await Promise.all([
        listAutomationAccounts(), listAutomationPresets(), listAutomationLocations(),
        listAutomationPhotos(), listAutomationLogs(100), getAutomationMeta(),
      ]);
      setAccounts(a); setPresets(p); setLocations(l); setPhotos(ph); setLogs(lg); setMeta(m);
    } catch (e: any) {
      setError(e?.message || 'Gagal memuat data automasi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refreshAll(); }, [refreshAll]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (pegawaiPickerRef.current && !pegawaiPickerRef.current.contains(e.target as Node)) setShowPegawaiOptions(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const filteredPegawaiOptions = useMemo(() => {
    const q = pegawaiSearch.trim().toLowerCase();
    if (!q) return pegawaiOptions.slice(0, 30);
    return pegawaiOptions.filter((p: any) => String(p.nama || '').toLowerCase().includes(q) || String(p.nip || '').toLowerCase().includes(q)).slice(0, 30);
  }, [pegawaiSearch, pegawaiOptions]);

  const openAccountForm = async (acc?: AutomationAccount) => {
    setError(''); setSuccess('');
    if (acc) {
      setEditingAccountId(acc.id);
      setAccountForm({ ...acc });
    } else {
      setEditingAccountId(null);
      setAccountForm({ ...emptyAccount(), deviceId: config.deviceId || '', latitude: config.latitude || '', longitude: config.longitude || '', idLokasi: config.idLokasi || '', kodeInstansi: config.kodeInstansi || '', kodeUnor: config.kodeUnor || '', workMode: config.workMode || '1', versi: config.versi || '2.0.0' });
    }
    setShowAccountForm(true);
    if (pegawaiOptions.length === 0) {
      try {
        const raw = await loadPegawaiDatabase();
        pegawaiFullDbRef.current = raw;
        setPegawaiOptions(toPegawaiSearchList(raw));
      } catch {}
    }
  };

  const pickPegawaiForAccount = (p: any) => {
    const full = pegawaiFullDbRef.current.find((x: any) => String(x.id || x.id_pegawai) === String(p.id) || String(x.nip) === String(p.nip)) || p;
    setAccountForm(f => ({
      ...f,
      label: f.label || full.nama || '',
      idPegawai: String(full.id || full.id_pegawai || ''),
      nip: String(full.nip || ''),
      nama: String(full.nama || ''),
      deviceId: String(full.emei || full.imei || full.device_id || full.sim_serial || f.deviceId || ''),
      latitude: String(full.latitude || full.lat || f.latitude || ''),
      longitude: String(full.longitude || full.long || f.longitude || ''),
      idLokasi: String(full.id_lokasi || f.idLokasi || ''),
      kodeInstansi: String(full.kode_instansi || f.kodeInstansi || ''),
      kodeUnor: String(full.kode_unor || full.unor || f.kodeUnor || ''),
      bedgenumber: String(full.badgenumber || full.emei || full.imei || f.bedgenumber || ''),
    }));
    setPegawaiSearch(`${full.nama} (${full.nip})`);
    setShowPegawaiOptions(false);
  };

  const saveAccount = async () => {
    setBusy('save-account'); setError(''); setSuccess('');
    try {
      if (!accountForm.idPegawai || !accountForm.nip) throw new Error('Pilih pegawai / isi ID Pegawai dan NIP.');
      await saveAutomationAccount({
        id: editingAccountId || undefined,
        label: accountForm.label || accountForm.nama || accountForm.nip || 'Akun',
        idPegawai: String(accountForm.idPegawai || ''),
        nip: String(accountForm.nip || ''),
        nama: String(accountForm.nama || ''),
        deviceId: String(accountForm.deviceId || ''),
        latitude: String(accountForm.latitude || ''),
        longitude: String(accountForm.longitude || ''),
        idLokasi: String(accountForm.idLokasi || ''),
        kodeInstansi: String(accountForm.kodeInstansi || ''),
        kodeUnor: String(accountForm.kodeUnor || ''),
        workMode: String(accountForm.workMode || '1'),
        versi: String(accountForm.versi || '2.0.0'),
        bedgenumber: String(accountForm.bedgenumber || accountForm.deviceId || ''),
        enabled: accountForm.enabled !== false,
      });
      setSuccess('Akun automasi tersimpan.');
      setShowAccountForm(false);
      await refreshAll();
    } catch (e: any) { setError(e?.message || 'Gagal menyimpan akun.'); }
    finally { setBusy(''); }
  };

  const removeAccount = async (id: string) => {
    if (!confirm('Hapus akun automasi ini beserta presetnya?')) return;
    setBusy('del-account'); setError('');
    try { await deleteAutomationAccount(id); setSuccess('Akun dihapus.'); await refreshAll(); }
    catch (e: any) { setError(e?.message || 'Gagal menghapus akun.'); }
    finally { setBusy(''); }
  };

  const toggleAccount = async (acc: AutomationAccount) => {
    setBusy(`toggle-acc-${acc.id}`);
    try { await saveAutomationAccount({ ...acc, enabled: !acc.enabled }); await refreshAll(); }
    catch (e: any) { setError(e?.message || 'Gagal mengubah status akun.'); }
    finally { setBusy(''); }
  };

  // Preset handlers
  const openPresetForm = (kind: AutomationKind, preset?: AutomationPreset) => {
    setError(''); setSuccess('');
    setPresetKind(kind);
    if (preset) {
      setEditingPresetId(preset.id);
      setPresetForm({
        accountId: preset.accountId,
        nama: preset.nama,
        tipe: preset.kind === 'presensi' ? preset.tipe : 'datang',
        jamMulai: preset.jamMulai,
        jamSelesai: preset.jamSelesai,
        hariAktif: [...preset.hariAktif],
        aktif: preset.aktif,
        lokasiIds: [...(preset.presensi?.lokasiIds || [])],
        stockFotoIds: [...(preset.presensi?.stockFotoIds || [])],
        prodTipe: (preset.produktifitas?.tipe || preset.tipe || 'mulai_tupoksi') as ProduktifitasTipe,
        idTupoksi: preset.produktifitas?.idTupoksi || '',
        namaTupoksi: preset.produktifitas?.namaTupoksi || '',
        tugas: preset.produktifitas?.tugas || '',
        keterangan: preset.produktifitas?.keterangan || '',
        autoProduktifitas: Array.isArray(preset.presensi?.autoProduktifitas) ? preset.presensi!.autoProduktifitas.map((a: any) => ({ ...a })) : [],
      });
    } else {
      setEditingPresetId(null);
      setPresetForm({
        accountId: accounts[0]?.id || '',
        nama: '',
        tipe: kind === 'presensi' ? 'datang' : 'datang',
        jamMulai: kind === 'presensi' ? '07:00' : '08:00',
        jamSelesai: kind === 'presensi' ? '09:00' : '10:00',
        hariAktif: [1,2,3,4,5] as HariKerja[],
        aktif: true,
        lokasiIds: [], stockFotoIds: [],
        prodTipe: 'mulai_tupoksi' as ProduktifitasTipe,
        idTupoksi: '', namaTupoksi: '', tugas: '', keterangan: '',
        autoProduktifitas: [],
      });
    }
    setShowPresetForm(true);
  };

  const fetchTupoksiForPreset = async () => {
    const acc = accounts.find(a => a.id === presetForm.accountId);
    const idPegawai = acc?.idPegawai;
    if (!idPegawai) { setError('Pilih akun terlebih dahulu untuk memuat tupoksi.'); return; }
    setLoadingTupoksi(true); setError('');
    try {
      const res = await sendRequest('/Tupoksi/get_data_tupoksi', { id_pegawai: idPegawai });
      let items: any[] = [];
      if (Array.isArray(res)) items = res;
      else if (Array.isArray(res?.data)) items = res.data;
      else if (Array.isArray(res?.tupoksi)) items = res.tupoksi;
      else if (Array.isArray(res?.tugas)) items = res.tugas;
      setTupoksiOptions(items);
      if (items.length === 0) setSuccess('Tidak ada tupoksi ditemukan untuk akun ini.');
    } catch (e: any) { setError(e?.message || 'Gagal memuat tupoksi.'); }
    finally { setLoadingTupoksi(false); }
  };

  const savePreset = async () => {
    setBusy('save-preset'); setError(''); setSuccess('');
    try {
      if (!presetForm.accountId) throw new Error('Pilih akun.');
      if (!presetForm.nama.trim()) throw new Error('Nama preset wajib diisi.');
      if (!presetForm.hariAktif.length) throw new Error('Pilih minimal satu hari aktif.');
      if (presetKind === 'presensi') {
        if (!presetForm.stockFotoIds.length) throw new Error('Pilih minimal satu foto stok untuk preset presensi.');
        await saveAutomationPreset({
          id: editingPresetId || undefined,
          accountId: presetForm.accountId,
          kind: 'presensi',
          nama: presetForm.nama.trim(),
          tipe: presetForm.tipe as PresensiTipe,
          jamMulai: presetForm.jamMulai,
          jamSelesai: presetForm.jamSelesai,
          hariAktif: presetForm.hariAktif,
          aktif: !!presetForm.aktif,
          presensi: {
            lokasiIds: presetForm.lokasiIds,
            stockFotoIds: presetForm.stockFotoIds,
            autoProduktifitas: (presetForm.autoProduktifitas || []).slice(0, 3),
          },
        });
      } else {
        const prodTipe = presetForm.prodTipe as ProduktifitasTipe;
        if (prodTipe === 'mulai_tupoksi' && !presetForm.idTupoksi && !presetForm.namaTupoksi) throw new Error('Isi ID/Nama Tupoksi.');
        if (prodTipe === 'mulai_non_tupoksi' && !presetForm.tugas) throw new Error('Isi nama tugas non-tupoksi.');
        await saveAutomationPreset({
          id: editingPresetId || undefined,
          accountId: presetForm.accountId,
          kind: 'produktifitas',
          nama: presetForm.nama.trim(),
          tipe: prodTipe,
          jamMulai: presetForm.jamMulai,
          jamSelesai: presetForm.jamSelesai,
          hariAktif: presetForm.hariAktif,
          aktif: !!presetForm.aktif,
          produktifitas: {
            tipe: prodTipe,
            idTupoksi: presetForm.idTupoksi,
            namaTupoksi: presetForm.namaTupoksi,
            tugas: presetForm.tugas,
            keterangan: presetForm.keterangan,
          },
        });
      }
      setSuccess('Preset tersimpan.');
      setShowPresetForm(false);
      await refreshAll();
    } catch (e: any) { setError(e?.message || 'Gagal menyimpan preset.'); }
    finally { setBusy(''); }
  };

  const removePreset = async (id: string) => {
    if (!confirm('Hapus preset ini?')) return;
    setBusy('del-preset');
    try { await deleteAutomationPreset(id); setSuccess('Preset dihapus.'); await refreshAll(); }
    catch (e: any) { setError(e?.message || 'Gagal hapus preset.'); }
    finally { setBusy(''); }
  };

  const togglePreset = async (p: AutomationPreset) => {
    setBusy(`toggle-preset-${p.id}`);
    try { await saveAutomationPreset({ ...p, aktif: !p.aktif }); await refreshAll(); }
    catch (e: any) { setError(e?.message || 'Gagal toggle preset.'); }
    finally { setBusy(''); }
  };

  // Photos
  const handlePhotoUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) { setError('File harus gambar.'); return; }
    setBusy('upload-photo'); setError('');
    try {
      const dataUrl = await resizeImageToDataUrl(file, 320, 0.5);
      await saveAutomationPhoto({ nama: file.name.replace(/\.[^.]+$/, '').slice(0, 60), dataUrl });
      setSuccess('Foto stok ditambahkan.');
      await refreshAll();
    } catch (e: any) { setError(e?.message || 'Gagal upload foto.'); }
    finally { setBusy(''); }
  };

  const removePhoto = async (id: string) => {
    if (!confirm('Hapus foto stok ini?')) return;
    setBusy('del-photo');
    try { await deleteAutomationPhoto(id); await refreshAll(); }
    catch (e: any) { setError(e?.message || 'Gagal hapus foto.'); }
    finally { setBusy(''); }
  };

  // Locations
  const saveLocation = async () => {
    setBusy('save-loc'); setError('');
    try {
      const lat = Number(locForm.latitude), lng = Number(locForm.longitude);
      if (!locForm.nama.trim()) throw new Error('Nama lokasi wajib diisi.');
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error('Koordinat tidak valid.');
      await saveAutomationLocation({ accountId: locForm.accountId || '', nama: locForm.nama.trim(), latitude: lat, longitude: lng });
      setLocForm({ accountId: locForm.accountId, nama: '', latitude: '', longitude: '' });
      setShowLocForm(false);
      setSuccess('Lokasi tersimpan.');
      await refreshAll();
    } catch (e: any) { setError(e?.message || 'Gagal simpan lokasi.'); }
    finally { setBusy(''); }
  };

  const removeLocation = async (id: string) => {
    if (!confirm('Hapus lokasi ini?')) return;
    try { await deleteAutomationLocation(id); await refreshAll(); }
    catch (e: any) { setError(e?.message || 'Gagal hapus lokasi.'); }
  };

  const toggleScheduler = async (v: boolean) => {
    setBusy('scheduler');
    try { await setSchedulerEnabled(v); await refreshAll(); }
    catch (e: any) { setError(e?.message || 'Gagal ubah status scheduler.'); }
    finally { setBusy(''); }
  };

  const doClearLogs = async () => {
    if (!confirm('Hapus semua log automasi?')) return;
    setBusy('clear-logs');
    try { await clearAutomationLogs(); await refreshAll(); }
    catch (e: any) { setError(e?.message || 'Gagal hapus log.'); }
    finally { setBusy(''); }
  };

  const runNow = async () => {
    setRunNowBusy(true); setError(''); setSuccess('');
    try {
      if (cronSecret) { try { localStorage.setItem('jadhuman_automation_cron_secret', cronSecret); } catch {} }
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (cronSecret) headers['Authorization'] = `Bearer ${cronSecret}`;
      const res = await fetch('/api/automation/run', { method: 'POST', headers, body: JSON.stringify({ dry_run: runNowDry, force: runNowForce }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setSuccess(`Run selesai: ${data.summary || 'OK'}`);
      await refreshAll();
    } catch (e: any) {
      setError(`Gagal jalankan automasi: ${e?.message || e}. Pastikan CRON_SECRET benar (jika endpoint diproteksi) atau jalankan via GitHub Actions workflow_dispatch.`);
    } finally { setRunNowBusy(false); }
  };

  const applyCopyFromAccount = async () => {
    if (!copySourceId) { setError('Pilih akun sumber terlebih dahulu.'); return; }
    const source = accounts.find(a => a.id === copySourceId);
    if (!source) { setError('Akun sumber tidak ditemukan.'); return; }
    const targets = accounts.filter(a => a.id !== copySourceId && (copyTargets === 'all' ? true : a.enabled));
    if (targets.length === 0) { setError('Tidak ada akun target aktif.'); return; }
    if (copySelectedPhotoIds.length === 0 && copySelectedProdPresetIds.length === 0 && !copyIncludeAutoProd) {
      setError('Pilih minimal satu foto, preset produktivitas, atau aktifkan auto-produktifitas untuk disalin.'); return;
    }
    setCopyBusy(true); setError(''); setSuccess('');
    try {
      const sourcePresets = presets.filter(p => p.accountId === copySourceId);
      const sourcePresensi = sourcePresets.filter(p => p.kind === 'presensi');
      const sourceProd = sourcePresets.filter(p => p.kind === 'produktifitas');
      const selectedPhotoIds = copySelectedPhotoIds.filter(id => photos.some(p => p.id === id));
      const selectedProd = sourceProd.filter(p => copySelectedProdPresetIds.includes(p.id));
      let created = 0, updated = 0;

      for (const tgt of targets) {
        const tgtPresetsNow = presets.filter(p => p.accountId === tgt.id);

        // 1) Terapkan foto terpilih ke preset presensi target (atau clone preset presensi sumber jika target belum punya)
        if (selectedPhotoIds.length > 0) {
          const tgtPresensi = tgtPresetsNow.filter(p => p.kind === 'presensi');
          if (tgtPresensi.length > 0) {
            for (const tp of tgtPresensi) {
              const merged = Array.from(new Set([...(tp.presensi?.stockFotoIds || []), ...selectedPhotoIds]));
              await saveAutomationPreset({ ...tp, presensi: { lokasiIds: tp.presensi?.lokasiIds || [], stockFotoIds: merged, autoProduktifitas: tp.presensi?.autoProduktifitas || [] } });
              updated++;
            }
          } else if (sourcePresensi.length > 0) {
            for (const sp of sourcePresensi) {
              await saveAutomationPreset({
                id: makeId('preset'),
                accountId: tgt.id,
                kind: 'presensi',
                nama: `${sp.nama} (dari ${source.label || source.nama})`,
                tipe: sp.tipe as any,
                jamMulai: sp.jamMulai, jamSelesai: sp.jamSelesai, hariAktif: [...sp.hariAktif], aktif: sp.aktif,
                presensi: {
                  lokasiIds: [...(sp.presensi?.lokasiIds || [])],
                  stockFotoIds: Array.from(new Set([...(sp.presensi?.stockFotoIds || []).filter((id: string) => selectedPhotoIds.includes(id)), ...selectedPhotoIds])),
                  autoProduktifitas: (sp.presensi?.autoProduktifitas || []).map((a: any) => ({ ...a })),
                },
              });
              created++;
            }
          }
        }

        // 2) Salin preset produktivitas terpilih
        if (selectedProd.length > 0) {
          for (const sp of selectedProd) {
            const exists = tgtPresetsNow.some(tp => tp.kind === 'produktifitas' && tp.tipe === sp.tipe && (tp.produktifitas?.idTupoksi || '') === (sp.produktifitas?.idTupoksi || '') && (tp.produktifitas?.tugas || '') === (sp.produktifitas?.tugas || '') && tp.nama === sp.nama);
            if (exists) continue;
            await saveAutomationPreset({
              id: makeId('preset'),
              accountId: tgt.id,
              kind: 'produktifitas',
              nama: sp.nama,
              tipe: sp.tipe as any,
              jamMulai: sp.jamMulai, jamSelesai: sp.jamSelesai, hariAktif: [...sp.hariAktif], aktif: sp.aktif,
              produktifitas: { ...(sp.produktifitas || { tipe: sp.tipe }) } as any,
            });
            created++;
          }
        }

        // 3) Salin auto-produktifitas setelah presensi dari sumber
        if (copyIncludeAutoProd) {
          const srcAuto = sourcePresensi.flatMap(p => p.presensi?.autoProduktifitas || []).slice(0, 3);
          if (srcAuto.length > 0) {
            const tgtPresensi = (await listAutomationPresets(tgt.id)).filter(p => p.kind === 'presensi');
            for (const tp of tgtPresensi) {
              const existing = tp.presensi?.autoProduktifitas || [];
              const merged = [...existing];
              for (const a of srcAuto) {
                if (merged.length >= 3) break;
                const dup = merged.some(m => m.tipe === a.tipe && (m.idTupoksi || '') === (a.idTupoksi || '') && (m.tugas || '') === (a.tugas || ''));
                if (!dup) merged.push({ ...a });
              }
              if (merged.length !== existing.length) {
                await saveAutomationPreset({ ...tp, presensi: { lokasiIds: tp.presensi?.lokasiIds || [], stockFotoIds: tp.presensi?.stockFotoIds || [], autoProduktifitas: merged } });
                updated++;
              }
            }
          }
        }
      }

      await refreshAll();
      setSuccess(`Konfigurasi diterapkan ke ${targets.length} akun. Preset dibuat: ${created}, preset diperbarui: ${updated}.`);
      setShowCopyPanel(false);
    } catch (e: any) {
      setError(e?.message || 'Gagal menerapkan konfigurasi.');
    } finally { setCopyBusy(false); }
  };

  const presensiPresets = presets.filter(p => p.kind === 'presensi');
  const produktifitasPresets = presets.filter(p => p.kind === 'produktifitas');

  const copySourcePresensi = useMemo(() => presets.filter(p => p.accountId === copySourceId && p.kind === 'presensi'), [presets, copySourceId]);
  const copySourceProd = useMemo(() => presets.filter(p => p.accountId === copySourceId && p.kind === 'produktifitas'), [presets, copySourceId]);
  const copySourcePhotoIds = useMemo(() => Array.from(new Set(copySourcePresensi.flatMap(p => p.presensi?.stockFotoIds || []))), [copySourcePresensi]);
  const copySourcePhotos = useMemo(() => copySourcePhotoIds.map(id => photos.find(p => p.id === id)).filter(Boolean) as AutomationStockPhoto[], [copySourcePhotoIds, photos]);
  const copySourceLogs = useMemo(() => {
    return logs.filter(l => {
      if (l.accountId !== copySourceId) return false;
      if (copyDateFrom && l.tanggal < copyDateFrom) return false;
      if (copyDateTo && l.tanggal > copyDateTo) return false;
      return true;
    }).slice(0, 20);
  }, [logs, copySourceId, copyDateFrom, copyDateTo]);

  useEffect(() => {
    // auto-select all when source changes
    setCopySelectedPhotoIds(copySourcePhotoIds);
    setCopySelectedProdPresetIds(copySourceProd.map(p => p.id));
  }, [copySourceId, copySourcePhotoIds.join('|'), copySourceProd.map(p => p.id).join('|')]);

  const tabBtn = (k: TabKey, label: string, count?: number) => (
    <button key={k} type="button" onClick={() => setTab(k)}
      className={`px-4 py-2.5 rounded-xl text-sm font-bold transition-all ${tab === k ? 'bg-blue-600 text-white shadow-sm' : 'bg-slate-100 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'}`}>
      {label}{typeof count === 'number' ? ` (${count})` : ''}
    </button>
  );

  return (
    <div className="w-full mx-auto space-y-5">
      {/* Header */}
      <SectionCard>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-blue-50 dark:bg-blue-500/10 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <Bot className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">Automasi Presensi & Produktivitas</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">Multi-akun, preset terjadwal, dijalankan via GitHub Actions cron (Vercel).</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="text-right">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Scheduler Global</p>
              <p className={`text-xs font-semibold ${meta.schedulerEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}`}>{meta.schedulerEnabled ? 'Aktif' : 'Nonaktif'}</p>
            </div>
            <Toggle value={meta.schedulerEnabled} onChange={toggleScheduler} />
            <SmallBtn variant="ghost" onClick={() => setShowRunNow(v => !v)}><KeyRound className="w-4 h-4" />Run Now</SmallBtn>
            <SmallBtn variant="ghost" onClick={() => void refreshAll()} disabled={loading}><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />Refresh</SmallBtn>
          </div>
        </div>

        {showRunNow && (
          <div className="mt-4 rounded-2xl border border-slate-200 dark:border-slate-700/60 bg-slate-50 dark:bg-slate-900/40 p-4 space-y-3">
            <p className="text-xs text-slate-600 dark:text-slate-300"><span className="font-bold">Run Manual:</span> Panggil <code className="px-1 py-0.5 rounded bg-white dark:bg-slate-800">/api/automation/run</code>. Jika endpoint diproteksi, isi <code className="px-1 py-0.5 rounded bg-white dark:bg-slate-800">CRON_SECRET</code>.</p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input type="password" value={cronSecret} onChange={e => setCronSecret(e.target.value)} placeholder="CRON_SECRET (opsional)"
                className="flex-1 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm" />
              <SmallBtn variant="primary" onClick={() => void runNow()} disabled={runNowBusy}><Play className={`w-4 h-4 ${runNowBusy ? 'animate-pulse' : ''}`} />{runNowBusy ? 'Menjalankan...' : 'Jalankan Sekarang'}</SmallBtn>
            </div>
            <div className="flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-300">
              <label className="flex items-center gap-2"><input type="checkbox" checked={runNowDry} onChange={e => setRunNowDry(e.target.checked)} />Dry run</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={runNowForce} onChange={e => setRunNowForce(e.target.checked)} />Force (abaikan gate waktu acak)</label>
            </div>
            <p className="text-[11px] text-slate-400">Alternatif utama: gunakan GitHub Actions <span className="font-semibold">workflow_dispatch</span> di <code>automation-cron.yml</code>.</p>
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-700/60 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Akun Aktif</p>
            <p className="text-2xl font-extrabold text-slate-800 dark:text-white">{accounts.filter(a => a.enabled).length}<span className="text-sm font-semibold text-slate-400">/{accounts.length}</span></p>
          </div>
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-700/60 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Preset Aktif</p>
            <p className="text-2xl font-extrabold text-slate-800 dark:text-white">{presets.filter(p => p.aktif).length}<span className="text-sm font-semibold text-slate-400">/{presets.length}</span></p>
          </div>
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-700/60 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Run Terakhir</p>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-1">{meta.lastRunAt ? new Date(meta.lastRunAt).toLocaleString('id-ID') : 'Belum ada'}</p>
            {meta.lastRunSummary && <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">{meta.lastRunSummary}</p>}
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 p-4">
          <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
            <p><span className="font-bold">Cara kerja:</span> GitHub Actions (<code className="px-1 py-0.5 rounded bg-white/70 dark:bg-slate-800">.github/workflows/automation-cron.yml</code>) berjalan tiap 5 menit, menjalankan <code className="px-1 py-0.5 rounded bg-white/70 dark:bg-slate-800">scripts/automation-runner.ts</code> untuk mengeksekusi preset yang jatuh tempo.</p>
            <p><span className="font-bold">Secret wajib di GitHub Repo:</span> <code className="px-1 py-0.5 rounded bg-white/70 dark:bg-slate-800">FIREBASE_SERVICE_ACCOUNT</code> (JSON service account Firebase). Opsional: <code className="px-1 py-0.5 rounded bg-white/70 dark:bg-slate-800">CRON_SECRET</code> untuk endpoint <code className="px-1 py-0.5 rounded bg-white/70 dark:bg-slate-800">/api/automation/run</code>.</p>
          </div>
        </div>
      </SectionCard>

      {(error || success) && (
        <div className={`rounded-2xl p-4 border text-sm font-medium flex items-start gap-2.5 ${error ? 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300' : 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-300'}`}>
          {error ? <XCircle className="w-4 h-4 mt-0.5 shrink-0" /> : <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />}
          <span className="flex-1">{error || success}</span>
          <button onClick={() => { setError(''); setSuccess(''); }} className="text-current/60 hover:text-current"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabBtn('akun', 'Akun', accounts.length)}
        {tabBtn('preset', 'Preset', presets.length)}
        {tabBtn('foto', 'Foto Stok', photos.length)}
        {tabBtn('lokasi', 'Lokasi', locations.length)}
        {tabBtn('log', 'Log', logs.length)}
      </div>

      {/* AKUN */}
      {tab === 'akun' && (
        <SectionCard>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Akun Automasi (Multi-Akun)</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Setiap akun mewakili satu pegawai dengan konfigurasi perangkat/lokasi untuk eksekusi otomatis.</p>
            </div>
            <div className="flex gap-2">
              <SmallBtn variant="ghost" onClick={() => setShowCopyPanel(v => !v)}><RefreshCw className="w-4 h-4" />Salin dari Akun</SmallBtn>
              <SmallBtn variant="primary" onClick={() => void openAccountForm()}><Plus className="w-4 h-4" />Tambah Akun</SmallBtn>
            </div>
          </div>

          {showCopyPanel && (
            <div className="mb-5 rounded-2xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/30 dark:bg-blue-500/5 p-4 space-y-4">
              <div>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">Terapkan Konfigurasi dari Akun Sumber</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Pilih akun sumber, rentang tanggal referensi, foto stok, dan preset produktivitas yang akan diterapkan ke akun aktif.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="sm:col-span-2 lg:col-span-1">
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Akun Sumber</label>
                  <select value={copySourceId} onChange={e => setCopySourceId(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm">
                    <option value="">Pilih akun sumber...</option>
                    {accounts.map(a => <option key={a.id} value={a.id}>{a.label || a.nama} ({a.nip})</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Dari Tanggal</label>
                  <input type="date" value={copyDateFrom} onChange={e => setCopyDateFrom(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Sampai Tanggal</label>
                  <input type="date" value={copyDateTo} onChange={e => setCopyDateTo(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Target</label>
                  <select value={copyTargets} onChange={e => setCopyTargets(e.target.value as any)} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm">
                    <option value="active">Semua akun aktif (kecuali sumber)</option>
                    <option value="all">Semua akun (kecuali sumber)</option>
                  </select>
                </div>
              </div>

              {copySourceId && (
                <>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Foto Stok dari Akun Sumber ({copySelectedPhotoIds.length}/{copySourcePhotos.length} dipilih)</p>
                      <div className="flex gap-2">
                        <button type="button" className="text-[11px] font-semibold text-blue-600" onClick={() => setCopySelectedPhotoIds(copySourcePhotos.map(p => p.id))}>Pilih Semua</button>
                        <button type="button" className="text-[11px] font-semibold text-slate-500" onClick={() => setCopySelectedPhotoIds([])}>Kosongkan</button>
                      </div>
                    </div>
                    {copySourcePhotos.length === 0 ? <p className="text-xs text-slate-400">Akun sumber belum punya foto di preset presensi.</p> : (
                      <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-8 gap-2 max-h-52 overflow-auto pr-1">
                        {copySourcePhotos.map(ph => {
                          const sel = copySelectedPhotoIds.includes(ph.id);
                          return (
                            <button key={ph.id} type="button" onClick={() => setCopySelectedPhotoIds(prev => sel ? prev.filter(x => x !== ph.id) : [...prev, ph.id])}
                              className={`relative rounded-lg overflow-hidden border-2 aspect-square ${sel ? 'border-blue-500 ring-2 ring-blue-200 dark:ring-blue-500/30' : 'border-slate-200 dark:border-slate-700'}`} title={ph.nama}>
                              <img src={ph.dataUrl} alt={ph.nama} className="w-full h-full object-cover" />
                              {sel && <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-blue-600 text-white text-[9px] flex items-center justify-center">✓</span>}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Preset Produktivitas Sumber ({copySelectedProdPresetIds.length}/{copySourceProd.length} dipilih)</p>
                      <div className="flex gap-2">
                        <button type="button" className="text-[11px] font-semibold text-blue-600" onClick={() => setCopySelectedProdPresetIds(copySourceProd.map(p => p.id))}>Pilih Semua</button>
                        <button type="button" className="text-[11px] font-semibold text-slate-500" onClick={() => setCopySelectedProdPresetIds([])}>Kosongkan</button>
                      </div>
                    </div>
                    {copySourceProd.length === 0 ? <p className="text-xs text-slate-400">Akun sumber belum punya preset produktivitas.</p> : (
                      <div className="space-y-1 max-h-44 overflow-auto pr-1">
                        {copySourceProd.map(p => {
                          const sel = copySelectedProdPresetIds.includes(p.id);
                          return (
                            <label key={p.id} className="flex items-start gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700/50 cursor-pointer text-xs">
                              <input type="checkbox" checked={sel} onChange={() => setCopySelectedProdPresetIds(prev => sel ? prev.filter(x => x !== p.id) : [...prev, p.id])} className="mt-0.5" />
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-700 dark:text-slate-200 truncate">{p.nama} <span className="text-slate-400">({tipeLabel('produktifitas', p.tipe)})</span></p>
                                <p className="text-[11px] text-slate-400 truncate">{p.jamMulai}-{p.jamSelesai} • {formatHariAktif(p.hariAktif)}</p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                    <input type="checkbox" checked={copyIncludeAutoProd} onChange={e => setCopyIncludeAutoProd(e.target.checked)} />
                    Salin auto-produktifitas setelah presensi dari akun sumber
                  </label>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800 p-3">
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">Log Referensi Akun Sumber {copyDateFrom || copyDateTo ? `(${copyDateFrom || '...'} s/d ${copyDateTo || '...'})` : '(semua tanggal)'}</p>
                    {copySourceLogs.length === 0 ? <p className="text-xs text-slate-400">Tidak ada log pada rentang ini.</p> : (
                      <div className="space-y-1 max-h-36 overflow-auto pr-1">
                        {copySourceLogs.map(l => (
                          <div key={l.id} className="text-[11px] text-slate-500 dark:text-slate-400 flex justify-between gap-2">
                            <span className="truncate">{l.tanggal} • {l.presetNama} • {l.status}</span>
                            <span className="shrink-0">{new Date(l.executedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              <div className="flex gap-2 justify-end">
                <SmallBtn variant="ghost" onClick={() => setShowCopyPanel(false)}>Batal</SmallBtn>
                <SmallBtn variant="primary" onClick={() => void applyCopyFromAccount()} disabled={copyBusy}>{copyBusy ? 'Menerapkan...' : 'Terapkan ke Akun Aktif'}</SmallBtn>
              </div>
            </div>
          )}

          {accounts.length === 0 ? (
            <div className="text-center py-10 text-slate-400 text-sm">Belum ada akun automasi. Tambahkan akun untuk mulai membuat preset.</div>
          ) : (
            <div className="space-y-3">
              {accounts.map(acc => (
                <div key={acc.id} className="rounded-2xl border border-slate-200 dark:border-slate-700/60 p-4 bg-slate-50/50 dark:bg-slate-900/20">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-bold text-slate-800 dark:text-slate-100 truncate">{acc.label || acc.nama}</p>
                        {acc.enabled ? <Badge tone="emerald">Aktif</Badge> : <Badge tone="slate">Nonaktif</Badge>}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{acc.nama} • NIP {acc.nip} • ID {acc.idPegawai}</p>
                      <p className="text-[11px] text-slate-400 mt-1">Device: {acc.deviceId || '-'} • Lokasi: {acc.latitude || '-'}, {acc.longitude || '-'} • Kode Unor: {acc.kodeUnor || '-'}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <SmallBtn variant={acc.enabled ? 'warning' : 'success'} onClick={() => void toggleAccount(acc)} disabled={busy === `toggle-acc-${acc.id}`}>{acc.enabled ? <PowerOff className="w-3.5 h-3.5" /> : <Power className="w-3.5 h-3.5" />}{acc.enabled ? 'Nonaktifkan' : 'Aktifkan'}</SmallBtn>
                      <SmallBtn variant="ghost" onClick={() => void openAccountForm(acc)}><Pencil className="w-3.5 h-3.5" />Edit</SmallBtn>
                      <SmallBtn variant="danger" onClick={() => void removeAccount(acc.id)}><Trash2 className="w-3.5 h-3.5" />Hapus</SmallBtn>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {showAccountForm && (
            <div className="mt-6 rounded-2xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/30 dark:bg-blue-500/5 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-slate-800 dark:text-slate-100">{editingAccountId ? 'Edit Akun' : 'Tambah Akun Automasi'}</h4>
                <button onClick={() => setShowAccountForm(false)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
              </div>

              <div className="relative" ref={pegawaiPickerRef}>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Cari Pegawai (isi otomatis)</label>
                <input value={pegawaiSearch} onChange={e => { setPegawaiSearch(e.target.value); setShowPegawaiOptions(true); }}
                  placeholder="Ketik nama/NIP..." className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm" />
                {showPegawaiOptions && filteredPegawaiOptions.length > 0 && (
                  <div className="absolute z-20 mt-1 w-full max-h-56 overflow-auto rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 shadow-lg">
                    {filteredPegawaiOptions.map((p: any) => (
                      <button key={String(p.id || p.nip)} type="button" onClick={() => pickPegawaiForAccount(p)}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-700 border-b border-slate-100 dark:border-slate-700/50 last:border-b-0">
                        <span className="font-medium text-slate-800 dark:text-slate-100">{p.nama}</span>
                        <span className="text-slate-400"> • {p.nip}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  ['label','Label Akun'], ['nama','Nama'], ['nip','NIP'], ['idPegawai','ID Pegawai'],
                  ['deviceId','Device ID / IMEI / sim_serial'], ['bedgenumber','Badgenumber'],
                  ['latitude','Latitude'], ['longitude','Longitude'], ['idLokasi','ID Lokasi'],
                  ['kodeInstansi','Kode Instansi'], ['kodeUnor','Kode Unor'], ['workMode','Work Mode'], ['versi','Versi App'],
                ].map(([k, lbl]) => (
                  <div key={k}>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">{lbl}</label>
                    <input value={String((accountForm as any)[k] || '')} onChange={e => setAccountForm(f => ({ ...f, [k]: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm" />
                  </div>
                ))}
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                <input type="checkbox" checked={accountForm.enabled !== false} onChange={e => setAccountForm(f => ({ ...f, enabled: e.target.checked }))} />
                Akun aktif
              </label>
              <div className="flex gap-2 justify-end">
                <SmallBtn variant="ghost" onClick={() => setShowAccountForm(false)}>Batal</SmallBtn>
                <SmallBtn variant="primary" onClick={() => void saveAccount()} disabled={busy === 'save-account'}><Save className="w-4 h-4" />Simpan Akun</SmallBtn>
              </div>
            </div>
          )}
        </SectionCard>
      )}

      {/* PRESET */}
      {tab === 'preset' && (
        <SectionCard>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Preset Automasi</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Buat preset presensi dan produktifitas untuk tiap akun. Eksekusi mengikuti jendela waktu & hari aktif.</p>
            </div>
            <div className="flex gap-2">
              <SmallBtn variant="primary" onClick={() => openPresetForm('presensi')}><Plus className="w-4 h-4" />Preset Presensi</SmallBtn>
              <SmallBtn variant="primary" onClick={() => openPresetForm('produktifitas')}><Plus className="w-4 h-4" />Preset Produktivitas</SmallBtn>
            </div>
          </div>

          {presets.length === 0 ? (
            <div className="text-center py-10 text-slate-400 text-sm">Belum ada preset. Tambah preset presensi atau produktivitas.</div>
          ) : (
            <div className="space-y-6">
              <div>
                <h4 className="text-sm font-bold text-slate-700 dark:text-slate-200 mb-3 flex items-center gap-2"><Camera className="w-4 h-4 text-blue-500" />Presensi ({presensiPresets.length})</h4>
                <div className="space-y-3">
                  {presensiPresets.map(p => {
                    const acc = accounts.find(a => a.id === p.accountId);
                    return (
                      <div key={p.id} className="rounded-2xl border border-slate-200 dark:border-slate-700/60 p-4">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-bold text-slate-800 dark:text-slate-100">{p.nama}</p>
                              <Badge tone={p.tipe === 'datang' ? 'emerald' : p.tipe === 'pulang' ? 'amber' : 'violet'}>{tipeLabel('presensi', p.tipe)}</Badge>
                              {p.aktif ? <Badge tone="blue">Aktif</Badge> : <Badge tone="slate">Nonaktif</Badge>}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{acc?.label || acc?.nama || p.accountId} • {p.jamMulai}-{p.jamSelesai} WIB • {formatHariAktif(p.hariAktif)}</p>
                            <p className="text-[11px] text-slate-400 mt-1">Foto: {(p.presensi?.stockFotoIds || []).length} • Lokasi: {(p.presensi?.lokasiIds || []).length} • AutoProd: {(p.presensi?.autoProduktifitas || []).length}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <SmallBtn variant={p.aktif ? 'warning' : 'success'} onClick={() => void togglePreset(p)}>{p.aktif ? <PowerOff className="w-3.5 h-3.5" /> : <Power className="w-3.5 h-3.5" />}{p.aktif ? 'Off' : 'On'}</SmallBtn>
                            <SmallBtn variant="ghost" onClick={() => openPresetForm('presensi', p)}><Pencil className="w-3.5 h-3.5" />Edit</SmallBtn>
                            <SmallBtn variant="danger" onClick={() => void removePreset(p.id)}><Trash2 className="w-3.5 h-3.5" /></SmallBtn>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {presensiPresets.length === 0 && <p className="text-xs text-slate-400 italic">Belum ada preset presensi.</p>}
                </div>
              </div>

              <div>
                <h4 className="text-sm font-bold text-slate-700 dark:text-slate-200 mb-3 flex items-center gap-2"><Activity className="w-4 h-4 text-emerald-500" />Produktivitas ({produktifitasPresets.length})</h4>
                <div className="space-y-3">
                  {produktifitasPresets.map(p => {
                    const acc = accounts.find(a => a.id === p.accountId);
                    return (
                      <div key={p.id} className="rounded-2xl border border-slate-200 dark:border-slate-700/60 p-4">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-bold text-slate-800 dark:text-slate-100">{p.nama}</p>
                              <Badge tone={p.tipe === 'mulai_tupoksi' ? 'blue' : 'violet'}>{tipeLabel('produktifitas', p.tipe)}</Badge>
                              {p.aktif ? <Badge tone="blue">Aktif</Badge> : <Badge tone="slate">Nonaktif</Badge>}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{acc?.label || acc?.nama || p.accountId} • {p.jamMulai}-{p.jamSelesai} WIB • {formatHariAktif(p.hariAktif)}</p>
                            <p className="text-[11px] text-slate-400 mt-1">
                              {p.tipe === 'mulai_tupoksi' ? `Tupoksi: ${p.produktifitas?.namaTupoksi || p.produktifitas?.idTupoksi || '-'}` : `Tugas: ${p.produktifitas?.tugas || '-'}`}
                              {p.produktifitas?.keterangan ? ` • Ket: ${p.produktifitas.keterangan}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <SmallBtn variant={p.aktif ? 'warning' : 'success'} onClick={() => void togglePreset(p)}>{p.aktif ? <PowerOff className="w-3.5 h-3.5" /> : <Power className="w-3.5 h-3.5" />}{p.aktif ? 'Off' : 'On'}</SmallBtn>
                            <SmallBtn variant="ghost" onClick={() => openPresetForm('produktifitas', p)}><Pencil className="w-3.5 h-3.5" />Edit</SmallBtn>
                            <SmallBtn variant="danger" onClick={() => void removePreset(p.id)}><Trash2 className="w-3.5 h-3.5" /></SmallBtn>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {produktifitasPresets.length === 0 && <p className="text-xs text-slate-400 italic">Belum ada preset produktivitas.</p>}
                </div>
              </div>
            </div>
          )}

          {showPresetForm && (
            <div className="mt-6 rounded-2xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/30 dark:bg-blue-500/5 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-slate-800 dark:text-slate-100">{editingPresetId ? 'Edit' : 'Tambah'} Preset {presetKind === 'presensi' ? 'Presensi' : 'Produktivitas'}</h4>
                <button onClick={() => setShowPresetForm(false)} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Akun</label>
                  <select value={presetForm.accountId} onChange={e => setPresetForm((f: any) => ({ ...f, accountId: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm">
                    <option value="">Pilih akun...</option>
                    {accounts.map(a => <option key={a.id} value={a.id}>{a.label || a.nama} ({a.nip})</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Nama Preset</label>
                  <input value={presetForm.nama} onChange={e => setPresetForm((f: any) => ({ ...f, nama: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm" placeholder="Contoh: Presensi Pagi" />
                </div>

                {presetKind === 'presensi' ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Tipe Presensi</label>
                    <select value={presetForm.tipe} onChange={e => setPresetForm((f: any) => ({ ...f, tipe: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm">
                      <option value="datang">Datang / Masuk</option>
                      <option value="pulang">Pulang</option>
                      <option value="custom">Siang / Custom</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Tipe Produktivitas</label>
                    <select value={presetForm.prodTipe} onChange={e => setPresetForm((f: any) => ({ ...f, prodTipe: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm">
                      <option value="mulai_tupoksi">Mulai Tupoksi</option>
                      <option value="mulai_non_tupoksi">Mulai Non-Tupoksi</option>
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Jam Mulai</label>
                    <input type="time" value={presetForm.jamMulai} onChange={e => setPresetForm((f: any) => ({ ...f, jamMulai: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Jam Selesai</label>
                    <input type="time" value={presetForm.jamSelesai} onChange={e => setPresetForm((f: any) => ({ ...f, jamSelesai: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm" />
                  </div>
                </div>
              </div>

              {presetKind === 'produktifitas' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {presetForm.prodTipe === 'mulai_tupoksi' ? (
                    <>
                      <div className="sm:col-span-2 flex items-end gap-2">
                        <div className="flex-1">
                          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Pilih Tupoksi (dari akun)</label>
                          <select
                            value={presetForm.idTupoksi}
                            onChange={e => {
                              const id = e.target.value;
                              const opt = tupoksiOptions.find((t: any) => String(t.id_tupoksi || t.id || t.idTupoksi) === String(id));
                              setPresetForm((f: any) => ({ ...f, idTupoksi: id, namaTupoksi: opt ? String(opt.nama_tupoksi || opt.nama || opt.tugas || opt.deskripsi || '') : f.namaTupoksi }));
                            }}
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm"
                          >
                            <option value="">-- Pilih tupoksi / isi manual --</option>
                            {tupoksiOptions.map((t: any, i: number) => {
                              const id = String(t.id_tupoksi || t.id || t.idTupoksi || i);
                              const nm = String(t.nama_tupoksi || t.nama || t.tugas || t.deskripsi || `Tupoksi ${id}`);
                              return <option key={`${id}-${i}`} value={id}>{nm}</option>;
                            })}
                          </select>
                        </div>
                        <SmallBtn variant="ghost" onClick={() => void fetchTupoksiForPreset()} disabled={loadingTupoksi}><Download className={`w-4 h-4 ${loadingTupoksi ? 'animate-pulse' : ''}`} />Muat</SmallBtn>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">ID Tupoksi</label>
                        <input value={presetForm.idTupoksi} onChange={e => setPresetForm((f: any) => ({ ...f, idTupoksi: e.target.value }))}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm" placeholder="ID tupoksi" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Nama Tupoksi (opsional)</label>
                        <input value={presetForm.namaTupoksi} onChange={e => setPresetForm((f: any) => ({ ...f, namaTupoksi: e.target.value }))}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm" />
                      </div>
                    </>
                  ) : (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Nama Tugas Non-Tupoksi</label>
                      <input value={presetForm.tugas} onChange={e => setPresetForm((f: any) => ({ ...f, tugas: e.target.value }))}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm" placeholder="Contoh: Rapat koordinasi" />
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Keterangan / Deskripsi</label>
                    <textarea value={presetForm.keterangan} onChange={e => setPresetForm((f: any) => ({ ...f, keterangan: e.target.value }))}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm min-h-[72px]" placeholder="Keterangan aktivitas..." />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-2">Hari Aktif</label>
                <div className="flex flex-wrap gap-2">
                  {URUTAN_HARI.map(h => {
                    const active = presetForm.hariAktif.includes(h);
                    return (
                      <button key={h} type="button" onClick={() => setPresetForm((f: any) => ({ ...f, hariAktif: active ? f.hariAktif.filter((x: number) => x !== h) : [...f.hariAktif, h] }))}
                        className={`w-11 h-9 rounded-xl text-xs font-bold border transition-all ${active ? 'bg-blue-600 text-white border-blue-600' : 'bg-white dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-600'}`}>
                        {LABEL_HARI[h]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {presetKind === 'presensi' && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-2">Foto Stok (wajib, pilih minimal 1)</label>
                    {photos.length === 0 ? <p className="text-xs text-amber-600">Belum ada foto stok. Tambah di tab Foto Stok.</p> : (
                      <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2">
                        {photos.map(ph => {
                          const sel = presetForm.stockFotoIds.includes(ph.id);
                          return (
                            <button key={ph.id} type="button" onClick={() => setPresetForm((f: any) => ({ ...f, stockFotoIds: sel ? f.stockFotoIds.filter((x: string) => x !== ph.id) : [...f.stockFotoIds, ph.id] }))}
                              className={`relative rounded-xl overflow-hidden border-2 aspect-square ${sel ? 'border-blue-500 ring-2 ring-blue-200 dark:ring-blue-500/30' : 'border-slate-200 dark:border-slate-700'}`}>
                              <img src={ph.dataUrl} alt={ph.nama} className="w-full h-full object-cover" />
                              {sel && <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] flex items-center justify-center">✓</span>}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-2">Pool Lokasi (opsional, acak jika dipilih)</label>
                    <div className="max-h-40 overflow-auto rounded-xl border border-slate-200 dark:border-slate-700 p-2 space-y-1 bg-white dark:bg-slate-800">
                      {locations.length === 0 ? <p className="text-xs text-slate-400 p-2">Belum ada lokasi. Tambah di tab Lokasi.</p> : locations.map(loc => {
                        const sel = presetForm.lokasiIds.includes(loc.id);
                        return (
                          <label key={loc.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700/50 text-sm cursor-pointer">
                            <input type="checkbox" checked={sel} onChange={() => setPresetForm((f: any) => ({ ...f, lokasiIds: sel ? f.lokasiIds.filter((x: string) => x !== loc.id) : [...f.lokasiIds, loc.id] }))} />
                            <span className="truncate text-slate-700 dark:text-slate-200">{loc.nama}</span>
                            <span className="text-[11px] text-slate-400 ml-auto">{loc.latitude.toFixed(4)},{loc.longitude.toFixed(4)}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-emerald-200 dark:border-emerald-500/20 bg-emerald-50/30 dark:bg-emerald-500/5 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-100">Auto Produktivitas Setelah Presensi</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Otomatis mulai 1–3 aktivitas produktivitas setelah presensi sukses.</p>
                      </div>
                      <SmallBtn variant="primary" onClick={() => setPresetForm((f: any) => ({ ...f, autoProduktifitas: [...(f.autoProduktifitas || []), { tipe: 'mulai_tupoksi', idTupoksi: '', namaTupoksi: '', tugas: '', keterangan: '' }].slice(0,3) }))} disabled={(presetForm.autoProduktifitas || []).length >= 3}><Plus className="w-3.5 h-3.5" />Tambah</SmallBtn>
                    </div>
                    {(presetForm.autoProduktifitas || []).length === 0 && <p className="text-xs text-slate-400 italic">Belum ada auto produktivitas. Tambahkan 1–3 item.</p>}
                    {(presetForm.autoProduktifitas || []).map((ap: any, idx: number) => (
                      <div key={idx} className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800 p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Produktivitas #{idx + 1}</span>
                          <button type="button" className="text-rose-500 text-xs font-semibold" onClick={() => setPresetForm((f: any) => ({ ...f, autoProduktifitas: f.autoProduktifitas.filter((_: any, i: number) => i !== idx) }))}>Hapus</button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-500 mb-1">Tipe</label>
                            <select value={ap.tipe} onChange={e => { const v = e.target.value; setPresetForm((f: any) => { const arr = [...f.autoProduktifitas]; arr[idx] = { ...arr[idx], tipe: v }; return { ...f, autoProduktifitas: arr }; }); }}
                              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm">
                              <option value="mulai_tupoksi">Mulai Tupoksi</option>
                              <option value="mulai_non_tupoksi">Mulai Non-Tupoksi</option>
                            </select>
                          </div>
                          {ap.tipe === 'mulai_tupoksi' ? (
                            <div>
                              <label className="block text-[11px] font-bold text-slate-500 mb-1">Pilih Tupoksi (muat dulu)</label>
                              <select value={ap.idTupoksi || ''} onChange={e => {
                                const id = e.target.value;
                                const opt = tupoksiOptions.find((t: any) => String(t.id_tupoksi || t.id || t.idTupoksi) === String(id));
                                setPresetForm((f: any) => { const arr = [...f.autoProduktifitas]; arr[idx] = { ...arr[idx], idTupoksi: id, namaTupoksi: opt ? String(opt.nama_tupoksi || opt.nama || opt.tugas || opt.deskripsi || '') : arr[idx].namaTupoksi }; return { ...f, autoProduktifitas: arr }; });
                              }} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm">
                                <option value="">-- Pilih tupoksi --</option>
                                {tupoksiOptions.map((t: any, i: number) => { const id = String(t.id_tupoksi || t.id || t.idTupoksi || i); const nm = String(t.nama_tupoksi || t.nama || t.tugas || t.deskripsi || `Tupoksi ${id}`); return <option key={`${id}-${i}`} value={id}>{nm}</option>; })}
                              </select>
                            </div>
                          ) : (
                            <div>
                              <label className="block text-[11px] font-bold text-slate-500 mb-1">Nama Tugas</label>
                              <input value={ap.tugas || ''} onChange={e => setPresetForm((f: any) => { const arr = [...f.autoProduktifitas]; arr[idx] = { ...arr[idx], tugas: e.target.value }; return { ...f, autoProduktifitas: arr }; })}
                                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm" placeholder="Tugas non-tupoksi" />
                            </div>
                          )}
                          {ap.tipe === 'mulai_tupoksi' && (
                            <>
                              <div>
                                <label className="block text-[11px] font-bold text-slate-500 mb-1">ID Tupoksi</label>
                                <input value={ap.idTupoksi || ''} onChange={e => setPresetForm((f: any) => { const arr = [...f.autoProduktifitas]; arr[idx] = { ...arr[idx], idTupoksi: e.target.value }; return { ...f, autoProduktifitas: arr }; })}
                                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm" />
                              </div>
                              <div>
                                <label className="block text-[11px] font-bold text-slate-500 mb-1">Nama Tupoksi</label>
                                <input value={ap.namaTupoksi || ''} onChange={e => setPresetForm((f: any) => { const arr = [...f.autoProduktifitas]; arr[idx] = { ...arr[idx], namaTupoksi: e.target.value }; return { ...f, autoProduktifitas: arr }; })}
                                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm" />
                              </div>
                            </>
                          )}
                          <div className={ap.tipe === 'mulai_tupoksi' ? 'sm:col-span-2' : ''}>
                            <label className="block text-[11px] font-bold text-slate-500 mb-1">Keterangan</label>
                            <input value={ap.keterangan || ''} onChange={e => setPresetForm((f: any) => { const arr = [...f.autoProduktifitas]; arr[idx] = { ...arr[idx], keterangan: e.target.value }; return { ...f, autoProduktifitas: arr }; })}
                              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm" placeholder="Keterangan (opsional)" />
                          </div>
                        </div>
                      </div>
                    ))}
                    {(presetForm.autoProduktifitas || []).length > 0 && (
                      <SmallBtn variant="ghost" onClick={() => void fetchTupoksiForPreset()} disabled={loadingTupoksi}><Download className={`w-3.5 h-3.5 ${loadingTupoksi ? 'animate-pulse' : ''}`} />Muat Tupoksi Akun</SmallBtn>
                    )}
                  </div>
                </>
              )}

              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                <input type="checkbox" checked={!!presetForm.aktif} onChange={e => setPresetForm((f: any) => ({ ...f, aktif: e.target.checked }))} />
                Preset aktif
              </label>

              <div className="flex gap-2 justify-end">
                <SmallBtn variant="ghost" onClick={() => setShowPresetForm(false)}>Batal</SmallBtn>
                <SmallBtn variant="primary" onClick={() => void savePreset()} disabled={busy === 'save-preset'}><Save className="w-4 h-4" />Simpan Preset</SmallBtn>
              </div>
            </div>
          )}
        </SectionCard>
      )}

      {/* FOTO STOK */}
      {tab === 'foto' && (
        <SectionCard>
          <div className="flex items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Foto Stok</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Foto digunakan secara acak/bergiliran saat eksekusi preset presensi.</p>
            </div>
            <div>
              <input ref={photoInputRef} type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) void handlePhotoUpload(f); e.currentTarget.value = ''; }} />
              <SmallBtn variant="primary" onClick={() => photoInputRef.current?.click()} disabled={busy === 'upload-photo'}><ImageIcon className="w-4 h-4" />Upload Foto</SmallBtn>
            </div>
          </div>
          {photos.length === 0 ? <div className="text-center py-10 text-slate-400 text-sm">Belum ada foto stok.</div> : (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
              {photos.map(ph => (
                <div key={ph.id} className="group rounded-2xl border border-slate-200 dark:border-slate-700/60 overflow-hidden bg-slate-50 dark:bg-slate-900/30">
                  <div className="aspect-square"><img src={ph.dataUrl} alt={ph.nama} className="w-full h-full object-cover" /></div>
                  <div className="p-2">
                    <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate" title={ph.nama}>{ph.nama}</p>
                    <button onClick={() => void removePhoto(ph.id)} className="mt-1 text-[11px] text-rose-500 hover:text-rose-600 font-semibold">Hapus</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      )}

      {/* LOKASI */}
      {tab === 'lokasi' && (
        <SectionCard>
          <div className="flex items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Pool Lokasi</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Lokasi dapat dipilih acak per eksekusi presensi.</p>
            </div>
            <SmallBtn variant="primary" onClick={() => setShowLocForm(v => !v)}><Plus className="w-4 h-4" />Tambah Lokasi</SmallBtn>
          </div>

          {showLocForm && (
            <div className="mb-5 rounded-2xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/30 dark:bg-blue-500/5 p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Akun (opsional, kosong = global)</label>
                  <select value={locForm.accountId} onChange={e => setLocForm(f => ({ ...f, accountId: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm">
                    <option value="">Global (semua akun)</option>
                    {accounts.map(a => <option key={a.id} value={a.id}>{a.label || a.nama}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Nama Lokasi</label>
                  <input value={locForm.nama} onChange={e => setLocForm(f => ({ ...f, nama: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm" placeholder="Kantor / Koordinat" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Latitude</label>
                  <input value={locForm.latitude} onChange={e => setLocForm(f => ({ ...f, latitude: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm" placeholder="-7.865..." />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Longitude</label>
                  <input value={locForm.longitude} onChange={e => setLocForm(f => ({ ...f, longitude: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm" placeholder="111.469..." />
                </div>
              </div>
              <div className="flex gap-2 justify-end">
                <SmallBtn variant="ghost" onClick={() => setShowLocForm(false)}>Batal</SmallBtn>
                <SmallBtn variant="primary" onClick={() => void saveLocation()} disabled={busy === 'save-loc'}><Save className="w-4 h-4" />Simpan</SmallBtn>
              </div>
            </div>
          )}

          {locations.length === 0 ? <div className="text-center py-10 text-slate-400 text-sm">Belum ada lokasi.</div> : (
            <div className="space-y-2">
              {locations.map(loc => {
                const acc = accounts.find(a => a.id === loc.accountId);
                return (
                  <div key={loc.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700/60 p-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">{loc.nama}</p>
                      <p className="text-[11px] text-slate-400">{loc.latitude}, {loc.longitude} {acc ? `• ${acc.label || acc.nama}` : '• Global'}</p>
                    </div>
                    <SmallBtn variant="danger" onClick={() => void removeLocation(loc.id)}><Trash2 className="w-3.5 h-3.5" /></SmallBtn>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      )}

      {/* LOG */}
      {tab === 'log' && (
        <SectionCard>
          <div className="flex items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Log Eksekusi</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Riwayat eksekusi otomatis dari GitHub Actions cron / manual run.</p>
            </div>
            <SmallBtn variant="danger" onClick={() => void doClearLogs()} disabled={busy === 'clear-logs'}><Trash2 className="w-4 h-4" />Bersihkan</SmallBtn>
          </div>
          {logs.length === 0 ? <div className="text-center py-10 text-slate-400 text-sm">Belum ada log.</div> : (
            <div className="space-y-2 max-h-[60vh] overflow-auto pr-1">
              {logs.map(l => (
                <div key={l.id} className={`rounded-xl border p-3 ${l.status === 'success' ? 'border-emerald-200 dark:border-emerald-500/20 bg-emerald-50/50 dark:bg-emerald-500/5' : l.status === 'failed' ? 'border-rose-200 dark:border-rose-500/20 bg-rose-50/50 dark:bg-rose-500/5' : 'border-slate-200 dark:border-slate-700/60 bg-slate-50/50 dark:bg-slate-900/20'}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge tone={l.status === 'success' ? 'emerald' : l.status === 'failed' ? 'rose' : 'slate'}>{l.status}</Badge>
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{l.presetNama || l.presetId}</span>
                        <span className="text-[11px] text-slate-400">{l.accountLabel}</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{l.message}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{l.tanggal} • {new Date(l.executedAt).toLocaleString('id-ID')} • {l.kind}/{l.tipe} • {l.trigger}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
}

async function resizeImageToDataUrl(file: File, maxSize = 320, quality = 0.5): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Gagal membaca gambar'));
      i.src = url;
    });
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const scale = Math.min(1, maxSize / Math.max(w, h));
    const tw = Math.max(1, Math.round(w * scale));
    const th = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement('canvas');
    canvas.width = tw; canvas.height = th;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas tidak tersedia');
    ctx.drawImage(img, 0, 0, tw, th);
    let q = quality;
    let out = canvas.toDataURL('image/jpeg', q);
    while (out.length > 350_000 && q > 0.3) { q -= 0.05; out = canvas.toDataURL('image/jpeg', q); }
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}
