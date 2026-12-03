import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot, Plus, Trash2, Pencil, Power, PowerOff, Image as ImageIcon,
  RefreshCw, CheckCircle2, XCircle, Save, X, Camera, Info, Play, Download, Copy, CalendarDays, Clock, Users, Search,
} from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { sendRequest } from '../api';
import { loadPegawaiDatabase, toPegawaiSearchList } from '../lib/pegawaiData';
import Modal from '../components/ui/Modal';
import Select from '../components/ui/Select';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import DatePicker from '../components/ui/DatePicker';
import TimePicker from '../components/ui/TimePicker';
import {
  listAutomationAccounts, saveAutomationAccount, deleteAutomationAccount,
  listAutomationPresets, saveAutomationPreset, deleteAutomationPreset,
  listAutomationPhotos, saveAutomationPhoto, deleteAutomationPhoto,
  listAutomationLogs, clearAutomationLogs,
  getAutomationMeta, setSchedulerEnabled,
  formatHariAktif, tipeLabel, makeId,
  LABEL_HARI, URUTAN_HARI,
  type AutomationAccount, type AutomationPreset, type AutomationStockPhoto, type AutomationLog, type HariKerja, type AutomationKind, type PresensiTipe, type ProduktifitasTipe,
} from '../lib/automation';

type TabKey = 'akun' | 'preset' | 'foto' | 'log';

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

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700/60 shadow-sm p-6 sm:p-8 ${className}`}>{children}</div>;
}

function Btn({ children, onClick, variant = 'ghost', disabled, type = 'button' }: { children: React.ReactNode; onClick?: () => void; variant?: 'ghost'|'primary'|'danger'|'success'|'warning'; disabled?: boolean; type?: 'button'|'submit' }) {
  const base = 'inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all active:scale-[0.98] disabled:opacity-45 disabled:pointer-events-none';
  const cls: Record<string,string> = {
    ghost: 'bg-slate-100 dark:bg-slate-700/60 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700',
    primary: 'bg-blue-600 text-white hover:bg-blue-700 shadow-sm shadow-blue-600/20',
    danger: 'bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/20',
    success: 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-500/20',
    warning: 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-500/20',
  };
  return <button type={type} onClick={onClick} disabled={disabled} className={`${base} ${cls[variant]}`}>{children}</button>;
}

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-bold text-slate-600 dark:text-slate-300">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-slate-400">{hint}</span>}
    </label>
  );
}

function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all ${props.className || ''}`} />;
}

function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all ${props.className || ''}`} />;
}


function photoDisplaySrc(photo: { dataUrl?: string; url?: string } | null | undefined): string {
  const src = String(photo?.dataUrl || (photo as any)?.url || '').trim();
  if (!src) return '';
  if (src.startsWith('data:image/')) return src;
  if (/^https?:\/\//i.test(src)) return src;
  if (/^[A-Za-z0-9+/=\s]+$/.test(src) && src.length > 100 && !src.startsWith('/')) return `data:image/jpeg;base64,${src.replace(/\s/g, '')}`;
  // relative path - proxy through app
  const path = src.startsWith('/') ? src : `/${src}`;
  return `/api/proxy-image?path=${encodeURIComponent(path)}`;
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
  const [photos, setPhotos] = useState<AutomationStockPhoto[]>([]);
  const [logs, setLogs] = useState<AutomationLog[]>([]);
  const [meta, setMeta] = useState<{ schedulerEnabled: boolean; lastRunAt?: number; lastRunSummary?: string }>({ schedulerEnabled: true });

  // Account modal
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [accountForm, setAccountForm] = useState<Partial<AutomationAccount>>(emptyAccount());
  const [pegawaiSearch, setPegawaiSearch] = useState('');
  const [pegawaiOptions, setPegawaiOptions] = useState<any[]>([]);
  const [showPegawaiOptions, setShowPegawaiOptions] = useState(false);
  const pegawaiPickerRef = useRef<HTMLDivElement>(null);
  const pegawaiFullDbRef = useRef<any[]>([]);

  // Preset modal
  const [showPresetModal, setShowPresetModal] = useState(false);
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null);
  const [presetKind, setPresetKind] = useState<AutomationKind>('presensi');
  const [presetForm, setPresetForm] = useState<any>({
    accountId: '', nama: '', tipe: 'datang', jamMulai: '07:00', jamSelesai: '09:00',
    hariAktif: [1,2,3,4,5] as HariKerja[], aktif: true,
    stockFotoIds: [] as string[],
    prodTipe: 'mulai_tupoksi' as ProduktifitasTipe, idTupoksi: '', namaTupoksi: '', tugas: '', keterangan: '',
    autoProduktifitas: [] as any[],
  });
  const [tupoksiOptions, setTupoksiOptions] = useState<any[]>([]);
  const [loadingTupoksi, setLoadingTupoksi] = useState(false);

  // Copy panel
  const [showCopyPanel, setShowCopyPanel] = useState(false);
  const [copySourceId, setCopySourceId] = useState('');
  const [copyTargets, setCopyTargets] = useState<'active' | 'all'>('active');
  const [copyDateFrom, setCopyDateFrom] = useState('');
  const [copyDateTo, setCopyDateTo] = useState('');
  const [copySelectedPhotoIds, setCopySelectedPhotoIds] = useState<string[]>([]);
  const [copySelectedProdPresetIds, setCopySelectedProdPresetIds] = useState<string[]>([]);
  const [copyIncludeAutoProd, setCopyIncludeAutoProd] = useState(true);
  const [copyBusy, setCopyBusy] = useState(false);

  // Run now
  const [cronSecret, setCronSecret] = useState(() => { try { return localStorage.getItem('jadhuman_automation_cron_secret') || ''; } catch { return ''; } });
  const [showRunNow, setShowRunNow] = useState(false);
  const [runNowBusy, setRunNowBusy] = useState(false);
  const [runNowDry, setRunNowDry] = useState(false);
  const [runNowForce, setRunNowForce] = useState(false);

  // Confirm dialog
  const [confirm, setConfirm] = useState<{ open: boolean; title: string; message: string; action: (() => Promise<void>) | null; tone?: 'danger'|'primary' }>({ open: false, title: '', message: '', action: null, tone: 'danger' });
  const [confirmBusy, setConfirmBusy] = useState(false);

  const photoInputRef = useRef<HTMLInputElement>(null);

  // Import foto dari riwayat
  const [showImportPhoto, setShowImportPhoto] = useState(false);
  const [importSource, setImportSource] = useState<'presensi'|'produktifitas'>('presensi');
  const [importPegawai, setImportPegawai] = useState<any | null>(null);
  const [importPegawaiSearch, setImportPegawaiSearch] = useState('');
  const [showImportPegawaiOptions, setShowImportPegawaiOptions] = useState(false);
  const [importDateFrom, setImportDateFrom] = useState('');
  const [importDateTo, setImportDateTo] = useState('');
  const [importLoading, setImportLoading] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [importResults, setImportResults] = useState<Array<{ key: string; src: string; previewSrc: string; dataUrl?: string; tanggal: string; label: string; selected: boolean }>>([]);
  const importPegawaiPickerRef = useRef<HTMLDivElement>(null);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      const [a, p, ph, lg, m] = await Promise.all([
        listAutomationAccounts(), listAutomationPresets(), listAutomationPhotos(), listAutomationLogs(100), getAutomationMeta(),
      ]);
      setAccounts(a); setPresets(p); setPhotos(ph); setLogs(lg); setMeta(m);
    } catch (e: any) { setError(e?.message || 'Gagal memuat data automasi.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refreshAll(); }, [refreshAll]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (pegawaiPickerRef.current && !pegawaiPickerRef.current.contains(e.target as Node)) setShowPegawaiOptions(false);
      if (importPegawaiPickerRef.current && !importPegawaiPickerRef.current.contains(e.target as Node)) setShowImportPegawaiOptions(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const filteredPegawaiOptions = useMemo(() => {
    const q = pegawaiSearch.trim().toLowerCase();
    if (!q) return pegawaiOptions.slice(0, 30);
    return pegawaiOptions.filter((p: any) => String(p.nama || '').toLowerCase().includes(q) || String(p.nip || '').toLowerCase().includes(q)).slice(0, 30);
  }, [pegawaiSearch, pegawaiOptions]);

  const filteredImportPegawaiOptions = useMemo(() => {
    const q = importPegawaiSearch.trim().toLowerCase();
    if (!q) return pegawaiOptions.slice(0, 30);
    return pegawaiOptions.filter((p: any) => String(p.nama || '').toLowerCase().includes(q) || String(p.nip || '').toLowerCase().includes(q)).slice(0, 30);
  }, [importPegawaiSearch, pegawaiOptions]);

  const askConfirm = (title: string, message: string, action: () => Promise<void>, tone: 'danger'|'primary' = 'danger') => {
    setConfirm({ open: true, title, message, action, tone });
  };
  const runConfirm = async () => {
    if (!confirm.action) return;
    setConfirmBusy(true);
    try { await confirm.action(); setConfirm({ open: false, title: '', message: '', action: null }); }
    catch (e: any) { setError(e?.message || 'Aksi gagal.'); }
    finally { setConfirmBusy(false); }
  };

  // --- Accounts ---
  const openAccountModal = async (acc?: AutomationAccount) => {
    setError(''); setSuccess('');
    if (acc) { setEditingAccountId(acc.id); setAccountForm({ ...acc }); }
    else {
      setEditingAccountId(null);
      setAccountForm({ ...emptyAccount(), deviceId: config.deviceId || '', latitude: config.latitude || '', longitude: config.longitude || '', idLokasi: config.idLokasi || '', kodeInstansi: config.kodeInstansi || '', kodeUnor: config.kodeUnor || '', workMode: config.workMode || '1', versi: config.versi || '2.0.0' });
    }
    setPegawaiSearch('');
    setShowAccountModal(true);
    if (pegawaiOptions.length === 0) {
      try { const raw = await loadPegawaiDatabase(); pegawaiFullDbRef.current = raw; setPegawaiOptions(toPegawaiSearchList(raw)); } catch {}
    }
  };
  const pickPegawaiForAccount = (p: any) => {
    const full = pegawaiFullDbRef.current.find((x: any) => String(x.id || x.id_pegawai) === String(p.id) || String(x.nip) === String(p.nip)) || p;
    setAccountForm(f => ({ ...f, label: f.label || full.nama || '', idPegawai: String(full.id || full.id_pegawai || ''), nip: String(full.nip || ''), nama: String(full.nama || ''), deviceId: String(full.emei || full.imei || full.device_id || full.sim_serial || f.deviceId || ''), latitude: String(full.latitude || full.lat || f.latitude || ''), longitude: String(full.longitude || full.long || f.longitude || ''), idLokasi: String(full.id_lokasi || f.idLokasi || ''), kodeInstansi: String(full.kode_instansi || f.kodeInstansi || ''), kodeUnor: String(full.kode_unor || full.unor || f.kodeUnor || ''), bedgenumber: String(full.badgenumber || full.emei || full.imei || f.bedgenumber || '') }));
    setPegawaiSearch(`${full.nama} (${full.nip})`); setShowPegawaiOptions(false);
  };
  const saveAccount = async () => {
    setBusy('save-account'); setError(''); setSuccess('');
    try {
      if (!accountForm.idPegawai || !accountForm.nip) throw new Error('Pilih pegawai / isi ID Pegawai dan NIP.');
      await saveAutomationAccount({ id: editingAccountId || undefined, label: accountForm.label || accountForm.nama || accountForm.nip || 'Akun', idPegawai: String(accountForm.idPegawai || ''), nip: String(accountForm.nip || ''), nama: String(accountForm.nama || ''), deviceId: String(accountForm.deviceId || ''), latitude: String(accountForm.latitude || ''), longitude: String(accountForm.longitude || ''), idLokasi: String(accountForm.idLokasi || ''), kodeInstansi: String(accountForm.kodeInstansi || ''), kodeUnor: String(accountForm.kodeUnor || ''), workMode: String(accountForm.workMode || '1'), versi: String(accountForm.versi || '2.0.0'), bedgenumber: String(accountForm.bedgenumber || accountForm.deviceId || ''), enabled: accountForm.enabled !== false });
      setSuccess('Akun automasi tersimpan.'); setShowAccountModal(false); await refreshAll();
    } catch (e: any) { setError(e?.message || 'Gagal menyimpan akun.'); } finally { setBusy(''); }
  };
  const removeAccount = (id: string) => askConfirm('Hapus Akun', 'Hapus akun automasi ini beserta presetnya?', async () => { await deleteAutomationAccount(id); setSuccess('Akun dihapus.'); await refreshAll(); });
  const toggleAccount = async (acc: AutomationAccount) => { setBusy(`toggle-acc-${acc.id}`); try { await saveAutomationAccount({ ...acc, enabled: !acc.enabled }); await refreshAll(); } catch (e: any) { setError(e?.message || 'Gagal ubah status akun.'); } finally { setBusy(''); } };

  // --- Presets ---
  const openPresetModal = (kind: AutomationKind, preset?: AutomationPreset) => {
    setError(''); setSuccess(''); setPresetKind(kind);
    if (preset) {
      setEditingPresetId(preset.id);
      setPresetForm({ accountId: preset.accountId, nama: preset.nama, tipe: preset.kind === 'presensi' ? preset.tipe : 'datang', jamMulai: preset.jamMulai, jamSelesai: preset.jamSelesai, hariAktif: [...preset.hariAktif], aktif: preset.aktif, stockFotoIds: [...(preset.presensi?.stockFotoIds || [])], prodTipe: (preset.produktifitas?.tipe || preset.tipe || 'mulai_tupoksi') as ProduktifitasTipe, idTupoksi: preset.produktifitas?.idTupoksi || '', namaTupoksi: preset.produktifitas?.namaTupoksi || '', tugas: preset.produktifitas?.tugas || '', keterangan: preset.produktifitas?.keterangan || '', autoProduktifitas: Array.isArray(preset.presensi?.autoProduktifitas) ? preset.presensi!.autoProduktifitas.map((a: any) => ({ ...a })) : [] });
    } else {
      setEditingPresetId(null);
      setPresetForm({ accountId: accounts[0]?.id || '', nama: '', tipe: kind === 'presensi' ? 'datang' : 'datang', jamMulai: kind === 'presensi' ? '07:00' : '08:00', jamSelesai: kind === 'presensi' ? '09:00' : '10:00', hariAktif: [1,2,3,4,5] as HariKerja[], aktif: true, stockFotoIds: [], prodTipe: 'mulai_tupoksi' as ProduktifitasTipe, idTupoksi: '', namaTupoksi: '', tugas: '', keterangan: '', autoProduktifitas: [] });
    }
    setShowPresetModal(true);
  };
  const fetchTupoksiForPreset = async () => {
    const acc = accounts.find(a => a.id === presetForm.accountId);
    const idPegawai = acc?.idPegawai;
    if (!idPegawai) { setError('Pilih akun terlebih dahulu untuk memuat tupoksi.'); return; }
    setLoadingTupoksi(true); setError('');
    try {
      const res = await sendRequest('/Tupoksi/get_data_tupoksi', { id_pegawai: idPegawai });
      let items: any[] = [];
      if (Array.isArray(res)) items = res; else if (Array.isArray(res?.data)) items = res.data; else if (Array.isArray(res?.tupoksi)) items = res.tupoksi; else if (Array.isArray(res?.tugas)) items = res.tugas;
      setTupoksiOptions(items);
      if (items.length === 0) setSuccess('Tidak ada tupoksi ditemukan untuk akun ini.');
    } catch (e: any) { setError(e?.message || 'Gagal memuat tupoksi.'); } finally { setLoadingTupoksi(false); }
  };
  const savePreset = async () => {
    setBusy('save-preset'); setError(''); setSuccess('');
    try {
      if (!presetForm.accountId) throw new Error('Pilih akun.');
      if (!presetForm.nama.trim()) throw new Error('Nama preset wajib diisi.');
      if (!presetForm.hariAktif.length) throw new Error('Pilih minimal satu hari aktif.');
      if (presetKind === 'presensi') {
        if (!presetForm.stockFotoIds.length) throw new Error('Pilih minimal satu foto stok untuk preset presensi.');
        await saveAutomationPreset({ id: editingPresetId || undefined, accountId: presetForm.accountId, kind: 'presensi', nama: presetForm.nama.trim(), tipe: presetForm.tipe as PresensiTipe, jamMulai: presetForm.jamMulai, jamSelesai: presetForm.jamSelesai, hariAktif: presetForm.hariAktif, aktif: !!presetForm.aktif, presensi: { lokasiIds: [], stockFotoIds: presetForm.stockFotoIds, autoProduktifitas: (presetForm.autoProduktifitas || []).slice(0,3) } });
      } else {
        const prodTipe = presetForm.prodTipe as ProduktifitasTipe;
        if (prodTipe === 'mulai_tupoksi' && !presetForm.idTupoksi && !presetForm.namaTupoksi) throw new Error('Isi ID/Nama Tupoksi.');
        if (prodTipe === 'mulai_non_tupoksi' && !presetForm.tugas) throw new Error('Isi nama tugas non-tupoksi.');
        await saveAutomationPreset({ id: editingPresetId || undefined, accountId: presetForm.accountId, kind: 'produktifitas', nama: presetForm.nama.trim(), tipe: prodTipe, jamMulai: presetForm.jamMulai, jamSelesai: presetForm.jamSelesai, hariAktif: presetForm.hariAktif, aktif: !!presetForm.aktif, produktifitas: { tipe: prodTipe, idTupoksi: presetForm.idTupoksi, namaTupoksi: presetForm.namaTupoksi, tugas: presetForm.tugas, keterangan: presetForm.keterangan } });
      }
      setSuccess('Preset tersimpan.'); setShowPresetModal(false); await refreshAll();
    } catch (e: any) { setError(e?.message || 'Gagal menyimpan preset.'); } finally { setBusy(''); }
  };
  const removePreset = (id: string) => askConfirm('Hapus Preset', 'Hapus preset ini?', async () => { await deleteAutomationPreset(id); setSuccess('Preset dihapus.'); await refreshAll(); });
  const togglePreset = async (p: AutomationPreset) => { setBusy(`toggle-preset-${p.id}`); try { await saveAutomationPreset({ ...p, aktif: !p.aktif }); await refreshAll(); } catch (e: any) { setError(e?.message || 'Gagal toggle preset.'); } finally { setBusy(''); } };

  // --- Import foto dari riwayat ---
  const toDataUrlFromSrc = async (src: string): Promise<string | null> => {
    try {
      if (!src) return null;
      if (src.startsWith('data:image/')) return src;
      // raw base64?
      if (/^[A-Za-z0-9+/=\s]+$/.test(src) && src.length > 100 && !src.startsWith('http') && !src.startsWith('/')) {
        return `data:image/jpeg;base64,${src.replace(/\s/g, '')}`;
      }
      const url = src.startsWith('http') ? src : `/api/proxy-image?path=${encodeURIComponent(src.startsWith('/') ? src : `/${src}`)}`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const blob = await res.blob();
      if (!blob.type.startsWith('image/')) {
        // try still read as image
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      return dataUrl.startsWith('data:image/') ? dataUrl : null;
    } catch { return null; }
  };

  const fetchHistoryPhotos = async () => {
    if (!importPegawai?.id && !importPegawai?.idPegawai) { setError('Pilih pegawai sumber dari database terlebih dahulu.'); return; }
    if (!importDateFrom || !importDateTo) { setError('Pilih rentang tanggal.'); return; }
    if (importDateFrom > importDateTo) { setError('Tanggal awal tidak boleh melebihi tanggal akhir.'); return; }
    const from = new Date(importDateFrom + 'T00:00:00');
    const to = new Date(importDateTo + 'T00:00:00');
    const diffDays = Math.floor((to.getTime() - from.getTime()) / 86400000) + 1;
    if (diffDays > 31) { setError('Rentang tanggal maksimal 31 hari.'); return; }
    const idPegawai = String(importPegawai.idPegawai || importPegawai.id || '').trim();
    if (!idPegawai) { setError('ID Pegawai tidak valid.'); return; }

    setImportLoading(true); setError(''); setSuccess(''); setImportResults([]);
    try {
      const found: Array<{ key: string; src: string; previewSrc: string; tanggal: string; label: string; selected: boolean }> = [];
      const seen = new Set<string>();
      const fmtLocal = (dt: Date) => {
        const y = dt.getFullYear();
        const m = String(dt.getMonth() + 1).padStart(2, '0');
        const day = String(dt.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      };

      const pushImg = (raw: any, tanggal: string, label: string) => {
        let lamp = raw;
        if (!lamp) return;
        lamp = String(lamp).trim();
        if (!lamp || lamp === 'no_image.png' || lamp.includes('no_image')) return;
        const key = `${tanggal}|${lamp.slice(0, 120)}`;
        if (seen.has(key)) return;
        seen.add(key);
        const previewSrc = lamp.startsWith('data:image/') ? lamp
          : (/^[A-Za-z0-9+/=\s]+$/.test(lamp) && lamp.length > 100 && !lamp.startsWith('http') && !lamp.startsWith('/'))
            ? `data:image/jpeg;base64,${lamp.replace(/\s/g,'')}`
            : (lamp.startsWith('http') ? lamp : `/api/proxy-image?path=${encodeURIComponent(lamp.startsWith('/') ? lamp : `/${lamp}`)}`);
        found.push({ key, src: lamp, previewSrc, tanggal, label, selected: true });
      };

      if (importSource === 'presensi') {
        for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
          const tanggal = fmtLocal(d);
          try {
            const res = await sendRequest('/logActivity/log_detail', { id_pegawai: idPegawai, tanggal });
            const rows = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
            for (const item of rows) pushImg(item?.lampiran || item?.foto, tanggal, `Presensi ${tanggal}`);
          } catch { /* skip hari gagal */ }
        }
      } else {
        const res = await sendRequest('/Tupoksi/ambilDataAktivitas', { id_pegawai: idPegawai, tgl_mulai: importDateFrom, tgl_akhir: importDateTo });
        const rows = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
        for (const item of rows) {
          const tanggal = String(item?.tanggal || item?.tgl || item?.created_at || importDateFrom).slice(0, 10);
          pushImg(item?.lampiran || item?.foto || item?.file_lampiran, tanggal, `Produktivitas ${tanggal}`);
        }
      }

      if (found.length === 0) { setError('Tidak ada foto ditemukan pada riwayat/rentang tersebut.'); }
      setImportResults(found.slice(0, 60));
    } catch (e: any) {
      setError(e?.message || 'Gagal mengambil foto dari riwayat.');
    } finally { setImportLoading(false); }
  };

  const importSelectedPhotos = async () => {
    const selected = importResults.filter(r => r.selected);
    if (selected.length === 0) { setError('Pilih minimal satu foto untuk diimport.'); return; }
    setImportBusy(true); setError(''); setSuccess('');
    try {
      let ok = 0; let fail = 0;
      for (const item of selected) {
        try {
          let ref = String(item.src || '').trim();
          // Prefer link/path reference (sesuai permintaan: pakai linknya)
          if (ref.startsWith('data:image/')) {
            // already data url - keep
          } else if (/^https?:\/\//i.test(ref) || ref.startsWith('/')) {
            // keep URL/path as-is
          } else if (/^[A-Za-z0-9+/=\s]+$/.test(ref) && ref.length > 100) {
            ref = `data:image/jpeg;base64,${ref.replace(/\s/g, '')}`;
          } else if (ref) {
            // relative path like "uploads/..." - keep as path
            ref = ref.startsWith('/') ? ref : `/${ref}`;
          } else {
            ref = item.dataUrl || await toDataUrlFromSrc(item.src) || '';
          }
          if (!ref) { fail++; continue; }
          const nama = `riwayat-${item.tanggal}-${ok + 1}.jpg`;
          await saveAutomationPhoto({ nama, dataUrl: ref });
          ok++;
        } catch { fail++; }
      }
      if (ok > 0) setSuccess(`${ok} foto berhasil diimport dari riwayat.${fail ? ` (${fail} gagal)` : ''}`);
      else setError('Gagal mengimport foto terpilih.');
      if (ok > 0) { setShowImportPhoto(false); setImportResults([]); }
      await refreshAll();
    } catch (e: any) { setError(e?.message || 'Gagal import foto.'); }
    finally { setImportBusy(false); }
  };

  // --- Photos ---
  const onUploadPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy('upload-photo'); setError(''); setSuccess('');
    try {
      for (const f of Array.from(files)) {
        await new Promise<void>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = async () => {
            try {
              const dataUrl = String(reader.result || '');
              if (!dataUrl.startsWith('data:image/')) throw new Error('File bukan gambar.');
              await saveAutomationPhoto({ nama: f.name, dataUrl });
              resolve();
            } catch (e) { reject(e); }
          };
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(f);
        });
      }
      setSuccess(`${files.length} foto berhasil diupload.`);
      await refreshAll();
    } catch (e: any) { setError(e?.message || 'Gagal upload foto.'); }
    finally { setBusy(''); if (photoInputRef.current) photoInputRef.current.value = ''; }
  };
  const removePhoto = (id: string) => askConfirm('Hapus Foto Stok', 'Hapus foto stok ini dari automasi?', async () => { await deleteAutomationPhoto(id); setSuccess('Foto dihapus.'); await refreshAll(); });

  // --- Logs ---
  const doClearLogs = () => askConfirm('Bersihkan Log', 'Hapus semua log eksekusi automasi? Tindakan ini tidak dapat dibatalkan.', async () => { await clearAutomationLogs(); setSuccess('Log berhasil dibersihkan.'); await refreshAll(); });

  // --- Scheduler ---
  const toggleScheduler = async () => {
    setBusy('toggle-scheduler');
    try { await setSchedulerEnabled(!meta.schedulerEnabled); await refreshAll(); setSuccess(!meta.schedulerEnabled ? 'Scheduler diaktifkan.' : 'Scheduler dinonaktifkan.'); }
    catch (e: any) { setError(e?.message || 'Gagal mengubah scheduler.'); }
    finally { setBusy(''); }
  };

  // --- Run now ---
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
      setError(`Gagal jalankan automasi: ${e?.message || e}. Pastikan CRON_SECRET benar atau jalankan via GitHub Actions workflow_dispatch.`);
    } finally { setRunNowBusy(false); }
  };

  // --- Copy from account ---
  const copySourcePresensi = useMemo(() => presets.filter(p => p.accountId === copySourceId && p.kind === 'presensi'), [presets, copySourceId]);
  const copySourceProd = useMemo(() => presets.filter(p => p.accountId === copySourceId && p.kind === 'produktifitas'), [presets, copySourceId]);
  const copySourcePhotoIds = useMemo(() => Array.from(new Set(copySourcePresensi.flatMap(p => p.presensi?.stockFotoIds || []))), [copySourcePresensi]);
  const copySourcePhotos = useMemo(() => copySourcePhotoIds.map(id => photos.find(p => p.id === id)).filter(Boolean) as AutomationStockPhoto[], [copySourcePhotoIds, photos]);
  const copySourceLogs = useMemo(() => logs.filter(l => {
    if (l.accountId !== copySourceId) return false;
    if (copyDateFrom && l.tanggal < copyDateFrom) return false;
    if (copyDateTo && l.tanggal > copyDateTo) return false;
    return true;
  }).slice(0, 30), [logs, copySourceId, copyDateFrom, copyDateTo]);

  useEffect(() => {
    setCopySelectedPhotoIds(copySourcePhotoIds);
    setCopySelectedProdPresetIds(copySourceProd.map(p => p.id));
  }, [copySourceId]); // eslint-disable-line react-hooks/exhaustive-deps

  const applyCopyFromAccount = async () => {
    if (!copySourceId) { setError('Pilih akun sumber terlebih dahulu.'); return; }
    const source = accounts.find(a => a.id === copySourceId);
    if (!source) { setError('Akun sumber tidak ditemukan.'); return; }
    const targets = accounts.filter(a => a.id !== copySourceId && (copyTargets === 'all' ? true : a.enabled));
    if (targets.length === 0) { setError('Tidak ada akun target.'); return; }
    if (copySelectedPhotoIds.length === 0 && copySelectedProdPresetIds.length === 0 && !copyIncludeAutoProd) { setError('Pilih minimal satu item untuk disalin.'); return; }
    setCopyBusy(true); setError(''); setSuccess('');
    try {
      const selectedPhotoIds = copySelectedPhotoIds.filter(id => photos.some(p => p.id === id));
      const selectedProd = copySourceProd.filter(p => copySelectedProdPresetIds.includes(p.id));
      let created = 0, updated = 0;
      for (const tgt of targets) {
        const tgtPresetsNow = presets.filter(p => p.accountId === tgt.id);
        if (selectedPhotoIds.length > 0) {
          const tgtPresensi = tgtPresetsNow.filter(p => p.kind === 'presensi');
          if (tgtPresensi.length > 0) {
            for (const tp of tgtPresensi) {
              const merged = Array.from(new Set([...(tp.presensi?.stockFotoIds || []), ...selectedPhotoIds]));
              await saveAutomationPreset({ ...tp, presensi: { lokasiIds: [], stockFotoIds: merged, autoProduktifitas: tp.presensi?.autoProduktifitas || [] } });
              updated++;
            }
          } else if (copySourcePresensi.length > 0) {
            for (const sp of copySourcePresensi) {
              await saveAutomationPreset({ id: makeId('preset'), accountId: tgt.id, kind: 'presensi', nama: sp.nama, tipe: sp.tipe as any, jamMulai: sp.jamMulai, jamSelesai: sp.jamSelesai, hariAktif: [...sp.hariAktif], aktif: sp.aktif, presensi: { lokasiIds: [], stockFotoIds: selectedPhotoIds, autoProduktifitas: (sp.presensi?.autoProduktifitas || []).map((a: any) => ({ ...a })) } });
              created++;
            }
          }
        }
        if (selectedProd.length > 0) {
          for (const sp of selectedProd) {
            const exists = tgtPresetsNow.some(tp => tp.kind === 'produktifitas' && tp.tipe === sp.tipe && (tp.produktifitas?.idTupoksi || '') === (sp.produktifitas?.idTupoksi || '') && (tp.produktifitas?.tugas || '') === (sp.produktifitas?.tugas || '') && tp.nama === sp.nama);
            if (exists) continue;
            await saveAutomationPreset({ id: makeId('preset'), accountId: tgt.id, kind: 'produktifitas', nama: sp.nama, tipe: sp.tipe as any, jamMulai: sp.jamMulai, jamSelesai: sp.jamSelesai, hariAktif: [...sp.hariAktif], aktif: sp.aktif, produktifitas: { ...(sp.produktifitas || { tipe: sp.tipe }) } as any });
            created++;
          }
        }
        if (copyIncludeAutoProd) {
          const srcAuto = copySourcePresensi.flatMap(p => p.presensi?.autoProduktifitas || []).slice(0, 3);
          if (srcAuto.length > 0) {
            const tgtPresensiFresh = (await listAutomationPresets(tgt.id)).filter(p => p.kind === 'presensi');
            for (const tp of tgtPresensiFresh) {
              const existing = tp.presensi?.autoProduktifitas || [];
              const merged = [...existing];
              for (const a of srcAuto) { if (merged.length >= 3) break; const dup = merged.some(m => m.tipe === a.tipe && (m.idTupoksi || '') === (a.idTupoksi || '') && (m.tugas || '') === (a.tugas || '')); if (!dup) merged.push({ ...a }); }
              if (merged.length !== existing.length) { await saveAutomationPreset({ ...tp, presensi: { lokasiIds: [], stockFotoIds: tp.presensi?.stockFotoIds || [], autoProduktifitas: merged } }); updated++; }
            }
          }
        }
      }
      await refreshAll();
      setSuccess(`Konfigurasi diterapkan ke ${targets.length} akun. Preset dibuat: ${created}, preset diperbarui: ${updated}.`);
      setShowCopyPanel(false);
    } catch (e: any) { setError(e?.message || 'Gagal menerapkan konfigurasi.'); }
    finally { setCopyBusy(false); }
  };

  const presensiPresets = presets.filter(p => p.kind === 'presensi');
  const produktifitasPresets = presets.filter(p => p.kind === 'produktifitas');

  const accountOptions = accounts.map(a => ({ value: a.id, label: `${a.label || a.nama} (${a.nip})`, description: a.enabled ? 'Aktif' : 'Nonaktif' }));

  const tabs: { key: TabKey; label: string; count: number }[] = [
    { key: 'akun', label: 'Akun', count: accounts.length },
    { key: 'preset', label: 'Preset', count: presets.length },
    { key: 'foto', label: 'Foto Stok', count: photos.length },
    { key: 'log', label: 'Log', count: logs.length },
  ];

  const fmtTime = (ms?: number) => ms ? new Date(ms).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '-';

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-600 via-blue-600 to-indigo-700 p-6 sm:p-8 text-white shadow-xl shadow-blue-600/20">
        <div className="absolute -top-20 -right-20 w-56 h-56 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -bottom-16 -left-10 w-44 h-44 rounded-full bg-indigo-400/20 blur-2xl" />
        <div className="relative flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-bold uppercase tracking-wider"><Bot className="w-4 h-4" /> Automasi JADHUMAN</div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Automasi Presensi & Produktivitas</h1>
            <p className="text-blue-100 text-sm max-w-2xl">Eksekusi otomatis via GitHub Actions cron (Vercel). Multi-akun, preset presensi, preset produktivitas, dan auto-produktivitas setelah presensi.</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <span className="px-3 py-1.5 rounded-xl bg-white/15 text-xs font-semibold">{accounts.filter(a => a.enabled).length}/{accounts.length} akun aktif</span>
              <span className="px-3 py-1.5 rounded-xl bg-white/15 text-xs font-semibold">{presets.filter(p => p.aktif).length}/{presets.length} preset aktif</span>
              <span className="px-3 py-1.5 rounded-xl bg-white/15 text-xs font-semibold">{photos.length} foto stok</span>
            </div>
          </div>
          <div className="flex flex-col gap-3 w-full lg:w-auto lg:min-w-[280px]">
            <div className="rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-blue-100 font-semibold">Scheduler Global</p>
                  <p className="text-sm font-bold">{meta.schedulerEnabled ? 'Aktif' : 'Nonaktif'}</p>
                </div>
                <button type="button" role="switch" aria-checked={meta.schedulerEnabled} onClick={() => void toggleScheduler()} disabled={busy === 'toggle-scheduler'} className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-white/40 disabled:opacity-60 ${meta.schedulerEnabled ? 'bg-emerald-500' : 'bg-white/30'}`}>
                  <span className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm ring-0 transition-transform duration-200 ease-in-out ${meta.schedulerEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>
              <div className="text-[11px] text-blue-100/90 space-y-0.5">
                <p>Last run: {fmtTime(meta.lastRunAt)}</p>
                <p className="truncate" title={meta.lastRunSummary || ''}>{meta.lastRunSummary || 'Belum ada ringkasan'}</p>
              </div>
              <div className="flex gap-2">
                <Btn variant="ghost" onClick={() => setShowRunNow(true)}><Play className="w-4 h-4" />Run Now</Btn>
                <Btn variant="ghost" onClick={() => void refreshAll()}><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />Refresh</Btn>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Alerts */}
      {error && <div className="flex items-start gap-3 p-4 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300 text-sm"><XCircle className="w-5 h-5 shrink-0 mt-0.5" /><div className="flex-1">{error}</div><button onClick={() => setError('')} className="p-1 hover:bg-rose-100 dark:hover:bg-rose-500/20 rounded-lg"><X className="w-4 h-4" /></button></div>}
      {success && <div className="flex items-start gap-3 p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-sm"><CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" /><div className="flex-1">{success}</div><button onClick={() => setSuccess('')} className="p-1 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 rounded-lg"><X className="w-4 h-4" /></button></div>}

      {/* Tabs */}
      <div className="flex gap-2 p-1.5 bg-slate-100 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700/60 overflow-x-auto">
        {tabs.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)} className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap transition-all ${tab === t.key ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}>
            {t.label}
            <span className={`px-1.5 py-0.5 rounded-md text-[10px] ${tab === t.key ? 'bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-300' : 'bg-slate-200 dark:bg-slate-700 text-slate-500'}`}>{t.count}</span>
          </button>
        ))}
      </div>

      {/* AKUN */}
      {tab === 'akun' && (
        <Card>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Akun Automasi</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">Kelola multi-akun pegawai untuk eksekusi presensi dan produktivitas otomatis.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Btn variant="ghost" onClick={() => setShowCopyPanel(v => !v)}><Copy className="w-4 h-4" />Salin dari Akun</Btn>
              <Btn variant="primary" onClick={() => void openAccountModal()}><Plus className="w-4 h-4" />Tambah Akun</Btn>
            </div>
          </div>

          {showCopyPanel && (
            <div className="mb-6 rounded-2xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/40 dark:bg-blue-500/5 p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100">Salin Konfigurasi dari Akun Sumber</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Pilih sumber, rentang tanggal referensi, foto, dan preset produktivitas yang akan diterapkan.</p>
                </div>
                <button onClick={() => setShowCopyPanel(false)} className="p-1.5 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-500/20 text-slate-400"><X className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                <Field label="Akun Sumber">
                  <Select value={copySourceId} onChange={setCopySourceId} placeholder="Pilih akun sumber..." options={accountOptions} searchable />
                </Field>
                <Field label="Dari Tanggal"><DatePicker value={copyDateFrom} onChange={setCopyDateFrom} /></Field>
                <Field label="Sampai Tanggal"><DatePicker value={copyDateTo} onChange={setCopyDateTo} /></Field>
                <Field label="Target">
                  <Select value={copyTargets} onChange={v => setCopyTargets(v as any)} options={[{ value: 'active', label: 'Akun aktif (kecuali sumber)' }, { value: 'all', label: 'Semua akun (kecuali sumber)' }]} />
                </Field>
              </div>

              {copySourceId && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Foto Stok Sumber ({copySelectedPhotoIds.length}/{copySourcePhotos.length})</p>
                      <div className="flex gap-3 text-[11px] font-semibold">
                        <button type="button" className="text-blue-600 hover:underline" onClick={() => setCopySelectedPhotoIds(copySourcePhotos.map(p => p.id))}>Pilih Semua</button>
                        <button type="button" className="text-slate-500 hover:underline" onClick={() => setCopySelectedPhotoIds([])}>Kosongkan</button>
                      </div>
                    </div>
                    {copySourcePhotos.length === 0 ? <p className="text-xs text-slate-400">Akun sumber belum punya foto stok di preset presensi.</p> : (
                      <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-2 max-h-52 overflow-auto pr-1">
                        {copySourcePhotos.map(ph => {
                          const sel = copySelectedPhotoIds.includes(ph.id);
                          return (
                            <button key={ph.id} type="button" onClick={() => setCopySelectedPhotoIds(prev => sel ? prev.filter(x => x !== ph.id) : [...prev, ph.id])}
                              className={`relative rounded-xl overflow-hidden border-2 aspect-square transition-all ${sel ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-200 dark:border-slate-700 opacity-70 hover:opacity-100'}`} title={ph.nama}>
                              <img src={photoDisplaySrc(ph)} alt={ph.nama} className="w-full h-full object-cover" loading="lazy" />
                              {sel && <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] flex items-center justify-center">✓</span>}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Preset Produktivitas Sumber ({copySelectedProdPresetIds.length}/{copySourceProd.length})</p>
                      <div className="flex gap-3 text-[11px] font-semibold">
                        <button type="button" className="text-blue-600 hover:underline" onClick={() => setCopySelectedProdPresetIds(copySourceProd.map(p => p.id))}>Pilih Semua</button>
                        <button type="button" className="text-slate-500 hover:underline" onClick={() => setCopySelectedProdPresetIds([])}>Kosongkan</button>
                      </div>
                    </div>
                    {copySourceProd.length === 0 ? <p className="text-xs text-slate-400">Akun sumber belum punya preset produktivitas.</p> : (
                      <div className="space-y-1.5 max-h-44 overflow-auto pr-1">
                        {copySourceProd.map(p => {
                          const sel = copySelectedProdPresetIds.includes(p.id);
                          return (
                            <label key={p.id} className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${sel ? 'border-blue-200 bg-blue-50/50 dark:border-blue-500/30 dark:bg-blue-500/5' : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/30'}`}>
                              <input type="checkbox" checked={sel} onChange={() => setCopySelectedProdPresetIds(prev => sel ? prev.filter(x => x !== p.id) : [...prev, p.id])} className="mt-0.5 accent-blue-600" />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap"><span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{p.nama}</span><Badge tone={p.tipe === 'mulai_tupoksi' ? 'blue' : 'violet'}>{tipeLabel('produktifitas', p.tipe)}</Badge></div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{p.jamMulai}-{p.jamSelesai} WIB • {formatHariAktif(p.hariAktif)}</p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200 px-1">
                    <input type="checkbox" checked={copyIncludeAutoProd} onChange={e => setCopyIncludeAutoProd(e.target.checked)} className="accent-blue-600" />
                    Salin auto-produktifitas setelah presensi dari akun sumber
                  </label>

                  <div className="rounded-2xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800 p-4">
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-2 flex items-center gap-2"><CalendarDays className="w-4 h-4" />Log Referensi {copyDateFrom || copyDateTo ? `(${copyDateFrom || '...'} s/d ${copyDateTo || '...'})` : '(terbaru)'}</p>
                    {copySourceLogs.length === 0 ? <p className="text-xs text-slate-400">Tidak ada log pada rentang ini.</p> : (
                      <div className="space-y-1.5 max-h-40 overflow-auto pr-1">
                        {copySourceLogs.map(l => (
                          <div key={l.id} className="flex items-center justify-between gap-3 text-[11px] py-1.5 border-b border-slate-100 dark:border-slate-700/50 last:border-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <Badge tone={l.status === 'success' ? 'emerald' : l.status === 'failed' ? 'rose' : 'slate'}>{l.status}</Badge>
                              <span className="text-slate-600 dark:text-slate-300 truncate">{l.tanggal} • {l.presetNama}</span>
                            </div>
                            <span className="text-slate-400 shrink-0">{new Date(l.executedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Btn variant="ghost" onClick={() => setShowCopyPanel(false)}>Batal</Btn>
                <Btn variant="primary" onClick={() => void applyCopyFromAccount()} disabled={copyBusy}>{copyBusy ? <><RefreshCw className="w-4 h-4 animate-spin" />Menerapkan...</> : <><Copy className="w-4 h-4" />Terapkan ke Akun</>}</Btn>
              </div>
            </div>
          )}

          {accounts.length === 0 ? (
            <div className="text-center py-14">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-700/60 flex items-center justify-center mb-4"><Users className="w-8 h-8 text-slate-400" /></div>
              <p className="text-slate-500 dark:text-slate-400 text-sm">Belum ada akun automasi.</p>
              <p className="text-slate-400 text-xs mt-1">Tambah akun untuk mulai membuat preset presensi/produktifitas.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {accounts.map(acc => (
                <div key={acc.id} className="group rounded-2xl border border-slate-200 dark:border-slate-700/60 bg-slate-50/40 dark:bg-slate-900/20 p-4 sm:p-5 hover:border-slate-300 dark:hover:border-slate-600 transition-colors">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">{acc.label || acc.nama}</h3>
                        <Badge tone={acc.enabled ? 'emerald' : 'slate'}>{acc.enabled ? 'Aktif' : 'Nonaktif'}</Badge>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate">{acc.nama}{acc.nip ? ` • ${acc.nip}` : ''}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Btn variant={acc.enabled ? 'warning' : 'success'} onClick={() => void toggleAccount(acc)} disabled={busy === `toggle-acc-${acc.id}`}>{acc.enabled ? <PowerOff className="w-4 h-4" /> : <Power className="w-4 h-4" />}{acc.enabled ? 'Nonaktifkan' : 'Aktifkan'}</Btn>
                      <Btn variant="ghost" onClick={() => void openAccountModal(acc)}><Pencil className="w-4 h-4" />Edit</Btn>
                      <Btn variant="danger" onClick={() => removeAccount(acc.id)}><Trash2 className="w-4 h-4" /></Btn>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* PRESET */}
      {tab === 'preset' && (
        <div className="space-y-6">
          <Card>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Preset Presensi</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">Datang, pulang, atau custom. Bisa otomatis lanjut 1-3 produktivitas setelah presensi sukses.</p>
              </div>
              <Btn variant="primary" onClick={() => openPresetModal('presensi')}><Plus className="w-4 h-4" />Preset Presensi</Btn>
            </div>
            {presensiPresets.length === 0 ? <p className="text-sm text-slate-400 py-6 text-center">Belum ada preset presensi.</p> : (
              <div className="space-y-3">
                {presensiPresets.map(p => {
                  const acc = accounts.find(a => a.id === p.accountId);
                  const auto = p.presensi?.autoProduktifitas || [];
                  return (
                    <div key={p.id} className="rounded-2xl border border-slate-200 dark:border-slate-700/60 p-4 sm:p-5 bg-slate-50/40 dark:bg-slate-900/20">
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">{p.nama}</h3>
                            <Badge tone={p.tipe === 'datang' ? 'emerald' : p.tipe === 'pulang' ? 'amber' : 'violet'}>{tipeLabel('presensi', p.tipe)}</Badge>
                            {p.aktif ? <Badge tone="blue">Aktif</Badge> : <Badge tone="slate">Nonaktif</Badge>}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{acc?.label || acc?.nama || p.accountId} • {p.jamMulai}-{p.jamSelesai} WIB • {formatHariAktif(p.hariAktif)}</p>
                          <p className="text-[11px] text-slate-400 mt-1">Foto: {(p.presensi?.stockFotoIds || []).length} • Auto Produktivitas: {auto.length}</p>
                          {auto.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-2">
                              {auto.map((a, i) => <span key={i} className="inline-flex items-center px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium">{i+1}. {a.tipe === 'mulai_tupoksi' ? (a.namaTupoksi || 'Tupoksi') : (a.tugas || 'Non-Tupoksi')}</span>)}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Btn variant={p.aktif ? 'warning' : 'success'} onClick={() => void togglePreset(p)} disabled={busy === `toggle-preset-${p.id}`}>{p.aktif ? <PowerOff className="w-4 h-4" /> : <Power className="w-4 h-4" />}{p.aktif ? 'Off' : 'On'}</Btn>
                          <Btn variant="ghost" onClick={() => openPresetModal('presensi', p)}><Pencil className="w-4 h-4" />Edit</Btn>
                          <Btn variant="danger" onClick={() => removePreset(p.id)}><Trash2 className="w-4 h-4" /></Btn>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Preset Produktivitas</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">Mulai tupoksi atau non-tupoksi secara otomatis sesuai jadwal.</p>
              </div>
              <Btn variant="primary" onClick={() => openPresetModal('produktifitas')}><Plus className="w-4 h-4" />Preset Produktivitas</Btn>
            </div>
            {produktifitasPresets.length === 0 ? <p className="text-sm text-slate-400 py-6 text-center">Belum ada preset produktivitas.</p> : (
              <div className="space-y-3">
                {produktifitasPresets.map(p => {
                  const acc = accounts.find(a => a.id === p.accountId);
                  return (
                    <div key={p.id} className="rounded-2xl border border-slate-200 dark:border-slate-700/60 p-4 sm:p-5 bg-slate-50/40 dark:bg-slate-900/20">
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">{p.nama}</h3>
                            <Badge tone={p.tipe === 'mulai_tupoksi' ? 'blue' : 'violet'}>{tipeLabel('produktifitas', p.tipe)}</Badge>
                            {p.aktif ? <Badge tone="blue">Aktif</Badge> : <Badge tone="slate">Nonaktif</Badge>}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{acc?.label || acc?.nama || p.accountId} • {p.jamMulai}-{p.jamSelesai} WIB • {formatHariAktif(p.hariAktif)}</p>
                          <p className="text-[11px] text-slate-400 mt-1">{p.tipe === 'mulai_tupoksi' ? `Tupoksi: ${p.produktifitas?.namaTupoksi || p.produktifitas?.idTupoksi || '-'}` : `Tugas: ${p.produktifitas?.tugas || '-'}`}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Btn variant={p.aktif ? 'warning' : 'success'} onClick={() => void togglePreset(p)} disabled={busy === `toggle-preset-${p.id}`}>{p.aktif ? <PowerOff className="w-4 h-4" /> : <Power className="w-4 h-4" />}{p.aktif ? 'Off' : 'On'}</Btn>
                          <Btn variant="ghost" onClick={() => openPresetModal('produktifitas', p)}><Pencil className="w-4 h-4" />Edit</Btn>
                          <Btn variant="danger" onClick={() => removePreset(p.id)}><Trash2 className="w-4 h-4" /></Btn>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* FOTO */}
      {tab === 'foto' && (
        <Card>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Foto Stok</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">Foto digunakan secara acak saat eksekusi preset presensi. Bisa upload manual atau ambil dari riwayat presensi/produktifitas.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input ref={photoInputRef} type="file" accept="image/*" multiple className="hidden" onChange={e => void onUploadPhotos(e.target.files)} />
              <Btn variant="ghost" onClick={() => { 
                const to = new Date(); const from = new Date(); from.setDate(to.getDate() - 6);
                setImportDateFrom(from.toISOString().slice(0,10)); setImportDateTo(to.toISOString().slice(0,10));
                setImportResults([]); setImportPegawai(null); setImportPegawaiSearch(''); setShowImportPegawaiOptions(false);
                setShowImportPhoto(true);
                if (pegawaiOptions.length === 0) { loadPegawaiDatabase().then(raw => { pegawaiFullDbRef.current = raw; setPegawaiOptions(toPegawaiSearchList(raw)); }).catch(() => {}); }
              }}><Download className="w-4 h-4" />Ambil dari Riwayat</Btn>
              <Btn variant="primary" onClick={() => photoInputRef.current?.click()} disabled={busy === 'upload-photo'}><Camera className="w-4 h-4" />{busy === 'upload-photo' ? 'Mengupload...' : 'Upload Foto'}</Btn>
            </div>
          </div>
          {photos.length === 0 ? (
            <div className="text-center py-14 text-slate-400">
              <ImageIcon className="w-12 h-12 mx-auto mb-3 opacity-40" />
              <p className="text-sm">Belum ada foto stok.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
              {photos.map(ph => (
                <div key={ph.id} className="group rounded-2xl border border-slate-200 dark:border-slate-700/60 overflow-hidden bg-slate-50 dark:bg-slate-900/30">
                  <div className="aspect-square bg-slate-100 dark:bg-slate-800">
                    <img src={photoDisplaySrc(ph)} alt={ph.nama} className="w-full h-full object-cover" loading="lazy" />
                  </div>
                  <div className="p-3 flex items-center justify-between gap-2">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate" title={ph.nama}>{ph.nama}</p>
                    <button onClick={() => removePhoto(ph.id)} className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* LOG */}
      {tab === 'log' && (
        <Card>
          <div className="flex flex-col gap-4 mb-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Log Eksekusi</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">Riwayat eksekusi otomatis presensi dan produktivitas.</p>
              </div>
              {logs.length > 0 && <Btn variant="danger" onClick={doClearLogs}><Trash2 className="w-4 h-4" />Bersihkan Log</Btn>}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold"><Clock className="w-3.5 h-3.5" />Otomatis terhapus setelah 3 hari</span>
              <span className="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold">Sukses: {logs.filter(l=>l.status==='success').length}</span>
              <span className="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 font-semibold">Gagal: {logs.filter(l=>l.status==='failed').length}</span>
              <span className="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 font-semibold">Dilewati: {logs.filter(l=>l.status==='skipped').length}</span>
            </div>
          </div>

          {logs.length === 0 ? (
            <div className="text-center py-14">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-3"><Clock className="w-7 h-7 text-slate-400" /></div>
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Belum ada log eksekusi.</p>
              <p className="text-xs text-slate-400 mt-1">Log akan muncul saat automasi berjalan.</p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[65vh] overflow-auto pr-1">
              {logs.map(l => {
                const statusTone = l.status === 'success' ? 'emerald' : l.status === 'failed' ? 'rose' : l.status === 'skipped' ? 'amber' : 'slate';
                const statusLabel = l.status === 'success' ? 'Sukses' : l.status === 'failed' ? 'Gagal' : l.status === 'skipped' ? 'Dilewati' : l.status;
                return (
                  <div key={l.id} className="rounded-2xl border border-slate-200 dark:border-slate-700/60 p-4 bg-slate-50/40 dark:bg-slate-900/20">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge tone={statusTone as any}>{statusLabel}</Badge>
                          <Badge tone={l.kind === 'presensi' ? 'blue' : 'violet'}>{l.kind === 'presensi' ? 'Presensi' : 'Produktivitas'}</Badge>
                          <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">{l.presetNama || 'Preset'}</span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 break-words">
                          <span className="font-medium text-slate-600 dark:text-slate-300">{l.accountLabel || '-'}</span>
                          <span className="mx-1.5 text-slate-300 dark:text-slate-600">•</span>
                          {tipeLabel(l.kind, l.tipe)}
                          <span className="mx-1.5 text-slate-300 dark:text-slate-600">•</span>
                          {l.tanggal || '-'}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 break-words leading-relaxed">{l.message}</p>
                        {l.detail && <p className="text-[11px] text-slate-400 mt-1.5 break-all leading-relaxed">{l.detail}</p>}
                      </div>
                      <div className="text-[11px] text-slate-400 shrink-0 flex items-center gap-1.5 sm:pt-0.5">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{fmtTime(l.executedAt)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* RUN NOW MODAL */}
      <Modal open={showRunNow} onClose={() => setShowRunNow(false)} title="Jalankan Automasi Sekarang" subtitle="Panggil endpoint /api/automation/run secara manual." maxWidth="max-w-lg"
        footer={<div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setShowRunNow(false)}>Tutup</Btn><Btn variant="primary" onClick={() => void runNow()} disabled={runNowBusy}>{runNowBusy ? <><RefreshCw className="w-4 h-4 animate-spin" />Menjalankan...</> : <><Play className="w-4 h-4" />Jalankan</>}</Btn></div>}>
        <div className="space-y-4">
          <Field label="CRON_SECRET (opsional)" hint="Disimpan di browser ini untuk pemanggilan manual.">
            <TextInput type="password" value={cronSecret} onChange={e => setCronSecret(e.target.value)} placeholder="Masukkan CRON_SECRET jika endpoint diproteksi" />
          </Field>
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200"><input type="checkbox" checked={runNowDry} onChange={e => setRunNowDry(e.target.checked)} className="accent-blue-600" />Dry run (simulasi, tidak eksekusi ke Ponorogo)</label>
            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200"><input type="checkbox" checked={runNowForce} onChange={e => setRunNowForce(e.target.checked)} className="accent-blue-600" />Force (abaikan dedup/waktu, untuk test)</label>
          </div>
          <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 p-3 text-xs text-amber-700 dark:text-amber-300 flex gap-2"><Info className="w-4 h-4 shrink-0 mt-0.5" /><span>Untuk produksi, scheduler utama tetap GitHub Actions cron. Run Now ini untuk uji/manual trigger.</span></div>
        </div>
      </Modal>

      <ConfirmDialog open={confirm.open} onClose={() => setConfirm(c => ({ ...c, open: false }))} onConfirm={() => void runConfirm()} title={confirm.title} message={confirm.message} tone={confirm.tone} busy={confirmBusy} />

      {/* IMPORT FOTO DARI RIWAYAT */}
      <Modal open={showImportPhoto} onClose={() => setShowImportPhoto(false)} title="Ambil Foto dari Riwayat" subtitle="Ambil foto dari riwayat presensi/produktifitas pegawai langsung dari database." maxWidth="max-w-4xl"
        footer={
          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-400">{importResults.length > 0 ? `${importResults.filter(r=>r.selected).length} dari ${importResults.length} foto dipilih` : 'Pilih pegawai & rentang tanggal, lalu cari foto.'}</p>
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setShowImportPhoto(false)}>Tutup</Btn>
              <Btn variant="primary" onClick={() => void importSelectedPhotos()} disabled={importBusy || importResults.filter(r=>r.selected).length===0}>{importBusy ? <><RefreshCw className="w-4 h-4 animate-spin" />Mengimport...</> : <><Download className="w-4 h-4" />Import Terpilih</>}</Btn>
            </div>
          </div>
        }>
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Field label="Sumber Riwayat">
              <div className="grid grid-cols-2 gap-2">
                {([['presensi','Riwayat Presensi'],['produktifitas','Riwayat Produktivitas']] as const).map(([val, label]) => (
                  <button key={val} type="button" onClick={() => setImportSource(val)}
                    className={`px-3 py-2.5 rounded-xl text-xs font-bold border transition-all ${importSource===val ? 'bg-blue-600 text-white border-blue-600 shadow-sm' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600 hover:border-slate-300 dark:hover:border-slate-500'}`}>
                    {label}
                  </button>
                ))}
              </div>
            </Field>

            <Field label="Rentang Tanggal" hint="Maksimal 31 hari">
              <div className="grid grid-cols-2 gap-2">
                <DatePicker value={importDateFrom} onChange={setImportDateFrom} />
                <DatePicker value={importDateTo} onChange={setImportDateTo} />
              </div>
            </Field>
          </div>

          <Field label="Pegawai Sumber (Database)" hint="Cari langsung dari database pegawai, tanpa perlu membuat akun automasi.">
            <div className="relative" ref={importPegawaiPickerRef}>
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={importPegawaiSearch}
                  onChange={e => { setImportPegawaiSearch(e.target.value); setShowImportPegawaiOptions(true); if (importPegawai) setImportPegawai(null); }}
                  onFocus={() => { setShowImportPegawaiOptions(true); if (pegawaiOptions.length === 0) { loadPegawaiDatabase().then(raw => { pegawaiFullDbRef.current = raw; setPegawaiOptions(toPegawaiSearchList(raw)); }).catch(() => {}); } }}
                  placeholder="Ketik nama atau NIP pegawai..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
                />
              </div>

              {importPegawai && (
                <div className="mt-2 flex items-center gap-3 p-3 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20">
                  <div className="w-9 h-9 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold shrink-0">{String(importPegawai.nama||'?').split(' ').filter(Boolean).slice(0,2).map((p:string)=>p[0]).join('').toUpperCase()}</div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{importPegawai.nama}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">NIP {importPegawai.nip || '-'} • ID {importPegawai.id || importPegawai.idPegawai || '-'}</p>
                  </div>
                  <button type="button" onClick={() => { setImportPegawai(null); setImportPegawaiSearch(''); }} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"><X className="w-4 h-4" /></button>
                </div>
              )}

              {showImportPegawaiOptions && !importPegawai && (
                <div className="absolute z-30 mt-2 w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-xl max-h-64 overflow-auto p-1.5">
                  {filteredImportPegawaiOptions.length === 0 ? (
                    <div className="px-3 py-4 text-xs text-slate-400 text-center">{pegawaiOptions.length === 0 ? 'Memuat database pegawai...' : 'Pegawai tidak ditemukan.'}</div>
                  ) : filteredImportPegawaiOptions.map((p: any) => (
                    <button key={`${p.id}-${p.nip}`} type="button" onClick={() => { setImportPegawai(p); setImportPegawaiSearch(`${p.nama} (${p.nip || '-'})`); setShowImportPegawaiOptions(false); }}
                      className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-[10px] font-bold text-slate-600 dark:text-slate-300 shrink-0">{String(p.nama||'?').split(' ').filter(Boolean).slice(0,2).map((s:string)=>s[0]).join('').toUpperCase()}</div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">{p.nama}</div>
                        <div className="text-[11px] text-slate-400 truncate">{p.nip || '-'} • {p.unor || p.nama_unor || '-'}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </Field>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Btn variant="primary" onClick={() => void fetchHistoryPhotos()} disabled={importLoading || !importPegawai}>{importLoading ? <><RefreshCw className="w-4 h-4 animate-spin" />Mencari Foto...</> : <><Search className="w-4 h-4" />Cari Foto</>}</Btn>
            <span className="text-xs text-slate-400">Maks. 31 hari, hingga 60 foto.</span>
          </div>

          {importResults.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Foto ditemukan ({importResults.filter(r=>r.selected).length}/{importResults.length} dipilih)</p>
                <div className="flex gap-3 text-[11px] font-semibold">
                  <button type="button" className="text-blue-600 hover:underline" onClick={() => setImportResults(prev => prev.map(r => ({...r, selected: true})))}>Pilih Semua</button>
                  <button type="button" className="text-slate-500 hover:underline" onClick={() => setImportResults(prev => prev.map(r => ({...r, selected: false})))}>Kosongkan</button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-[45vh] overflow-auto pr-1">
                {importResults.map((r, i) => (
                  <button key={r.key} type="button" onClick={() => setImportResults(prev => prev.map((x,xi) => xi===i ? {...x, selected: !x.selected} : x))}
                    className={`relative rounded-xl border-2 overflow-hidden text-left transition-all ${r.selected ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-200 dark:border-slate-700 opacity-80 hover:opacity-100'}`}>
                    <div className="aspect-square bg-slate-100 dark:bg-slate-800">
                      <img src={r.previewSrc} alt={r.label} className="w-full h-full object-cover" loading="lazy" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display='none'; (e.currentTarget.nextElementSibling as HTMLElement | null)?.classList.remove('hidden'); }} />
                      <div className="hidden w-full h-full items-center justify-center text-slate-400 text-[10px] p-2"><div className="text-center"><ImageIcon className="w-6 h-6 mx-auto mb-1 opacity-50" /><div className="line-clamp-2">{r.label}</div></div></div>
                    </div>
                    <div className="p-2 border-t border-slate-100 dark:border-slate-700/60">
                      <p className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 truncate">{r.tanggal}</p>
                      <p className="text-[10px] text-slate-400 truncate">{r.label}</p>
                    </div>
                    {r.selected && <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] flex items-center justify-center shadow">✓</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* ACCOUNT MODAL */}
      <Modal open={showAccountModal} onClose={() => setShowAccountModal(false)} title={editingAccountId ? 'Edit Akun Automasi' : 'Tambah Akun Automasi'} subtitle="Konfigurasi akun pegawai untuk automasi." maxWidth="max-w-3xl"
        footer={<div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setShowAccountModal(false)}>Batal</Btn><Btn variant="primary" onClick={() => void saveAccount()} disabled={busy === 'save-account'}><Save className="w-4 h-4" />{busy === 'save-account' ? 'Menyimpan...' : 'Simpan Akun'}</Btn></div>}>
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Pilih Pegawai (database)" hint="Pilih untuk mengisi data otomatis.">
              <div className="relative" ref={pegawaiPickerRef}>
                <TextInput value={pegawaiSearch} onChange={e => { setPegawaiSearch(e.target.value); setShowPegawaiOptions(true); }} onFocus={() => setShowPegawaiOptions(true)} placeholder="Cari nama/NIP..." />
                {showPegawaiOptions && filteredPegawaiOptions.length > 0 && (
                  <div className="absolute z-30 mt-2 w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-xl max-h-56 overflow-auto p-1.5">
                    {filteredPegawaiOptions.map((p: any) => (
                      <button key={`${p.id}-${p.nip}`} type="button" onClick={() => pickPegawaiForAccount(p)} className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors">
                        <div className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">{p.nama}</div>
                        <div className="text-[11px] text-slate-400 truncate">{p.nip} • {p.unor || '-'}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </Field>
            <Field label="Label Akun"><TextInput value={accountForm.label || ''} onChange={e => setAccountForm(f => ({ ...f, label: e.target.value }))} placeholder="Contoh: Akun Utama" /></Field>
            <Field label="ID Pegawai"><TextInput value={accountForm.idPegawai || ''} onChange={e => setAccountForm(f => ({ ...f, idPegawai: e.target.value }))} /></Field>
            <Field label="NIP"><TextInput value={accountForm.nip || ''} onChange={e => setAccountForm(f => ({ ...f, nip: e.target.value }))} /></Field>
            <Field label="Nama"><TextInput value={accountForm.nama || ''} onChange={e => setAccountForm(f => ({ ...f, nama: e.target.value }))} /></Field>
            <Field label="Device ID / IMEI"><TextInput value={accountForm.deviceId || ''} onChange={e => setAccountForm(f => ({ ...f, deviceId: e.target.value }))} /></Field>
            <Field label="Latitude"><TextInput value={accountForm.latitude || ''} onChange={e => setAccountForm(f => ({ ...f, latitude: e.target.value }))} /></Field>
            <Field label="Longitude"><TextInput value={accountForm.longitude || ''} onChange={e => setAccountForm(f => ({ ...f, longitude: e.target.value }))} /></Field>
            <Field label="ID Lokasi"><TextInput value={accountForm.idLokasi || ''} onChange={e => setAccountForm(f => ({ ...f, idLokasi: e.target.value }))} /></Field>
            <Field label="Kode Instansi"><TextInput value={accountForm.kodeInstansi || ''} onChange={e => setAccountForm(f => ({ ...f, kodeInstansi: e.target.value }))} /></Field>
            <Field label="Kode Unor"><TextInput value={accountForm.kodeUnor || ''} onChange={e => setAccountForm(f => ({ ...f, kodeUnor: e.target.value }))} /></Field>
            <Field label="Work Mode"><TextInput value={accountForm.workMode || '1'} onChange={e => setAccountForm(f => ({ ...f, workMode: e.target.value }))} /></Field>
            <Field label="Versi App"><TextInput value={accountForm.versi || '2.0.0'} onChange={e => setAccountForm(f => ({ ...f, versi: e.target.value }))} /></Field>
            <Field label="Badge Number"><TextInput value={accountForm.bedgenumber || ''} onChange={e => setAccountForm(f => ({ ...f, bedgenumber: e.target.value }))} /></Field>
          </div>
          <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200"><input type="checkbox" checked={accountForm.enabled !== false} onChange={e => setAccountForm(f => ({ ...f, enabled: e.target.checked }))} className="accent-blue-600" />Akun aktif</label>
        </div>
      </Modal>

      {/* PRESET MODAL */}
      <Modal open={showPresetModal} onClose={() => setShowPresetModal(false)} title={editingPresetId ? 'Edit Preset' : `Tambah Preset ${presetKind === 'presensi' ? 'Presensi' : 'Produktivitas'}`} subtitle="Atur jadwal, akun, dan konfigurasi eksekusi otomatis." maxWidth="max-w-4xl"
        footer={<div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setShowPresetModal(false)}>Batal</Btn><Btn variant="primary" onClick={() => void savePreset()} disabled={busy === 'save-preset'}><Save className="w-4 h-4" />{busy === 'save-preset' ? 'Menyimpan...' : 'Simpan Preset'}</Btn></div>}>
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Akun">
              <Select value={presetForm.accountId} onChange={v => setPresetForm((f: any) => ({ ...f, accountId: v }))} placeholder="Pilih akun..." options={accountOptions} searchable />
            </Field>
            <Field label="Nama Preset">
              <TextInput value={presetForm.nama} onChange={e => setPresetForm((f: any) => ({ ...f, nama: e.target.value }))} placeholder={presetKind === 'presensi' ? 'Contoh: Presensi Datang Pagi' : 'Contoh: Mulai Tupoksi Pagi'} />
            </Field>
            <Field label="Tipe">
              {presetKind === 'presensi' ? (
                <Select value={presetForm.tipe} onChange={v => setPresetForm((f: any) => ({ ...f, tipe: v }))} options={[{ value: 'datang', label: 'Datang' }, { value: 'pulang', label: 'Pulang' }, { value: 'custom', label: 'Custom' }]} />
              ) : (
                <Select value={presetForm.prodTipe} onChange={v => setPresetForm((f: any) => ({ ...f, prodTipe: v }))} options={[{ value: 'mulai_tupoksi', label: 'Mulai Tupoksi' }, { value: 'mulai_non_tupoksi', label: 'Mulai Non-Tupoksi' }]} />
              )}
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Jam Mulai"><TimePicker value={presetForm.jamMulai} onChange={v => setPresetForm((f: any) => ({ ...f, jamMulai: v }))} /></Field>
              <Field label="Jam Selesai"><TimePicker value={presetForm.jamSelesai} onChange={v => setPresetForm((f: any) => ({ ...f, jamSelesai: v }))} /></Field>
            </div>
          </div>

          <Field label="Hari Aktif">
            <div className="flex flex-wrap gap-2">
              {URUTAN_HARI.map(h => {
                const active = presetForm.hariAktif.includes(h);
                return <button key={h} type="button" onClick={() => setPresetForm((f: any) => ({ ...f, hariAktif: active ? f.hariAktif.filter((x: HariKerja) => x !== h) : [...f.hariAktif, h] }))} className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${active ? 'bg-blue-600 text-white border-blue-600' : 'bg-white dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-600 hover:border-slate-300'}`}>{LABEL_HARI[h]}</button>;
              })}
            </div>
          </Field>

          {presetKind === 'presensi' && (
            <>
              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Foto Stok (wajib, pilih minimal 1)</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{presetForm.stockFotoIds.length} dari {photos.length} foto dipilih</p>
                  </div>
                  {photos.length > 0 && (
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => setPresetForm((f: any) => ({ ...f, stockFotoIds: photos.map(p => p.id) }))} className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 hover:underline">Pilih Semua</button>
                      <span className="text-slate-300 dark:text-slate-600">|</span>
                      <button type="button" onClick={() => setPresetForm((f: any) => ({ ...f, stockFotoIds: [] }))} className="text-[11px] font-semibold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 hover:underline">Hapus Semua</button>
                    </div>
                  )}
                </div>
                {photos.length === 0 ? <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-500/10 dark:border-amber-500/20 p-3 text-xs text-amber-700 dark:text-amber-300">Belum ada foto stok. Upload di tab Foto Stok.</div> : (
                  <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2">
                    {photos.map(ph => {
                      const sel = presetForm.stockFotoIds.includes(ph.id);
                      return (
                        <button key={ph.id} type="button" onClick={() => setPresetForm((f: any) => ({ ...f, stockFotoIds: sel ? f.stockFotoIds.filter((x: string) => x !== ph.id) : [...f.stockFotoIds, ph.id] }))}
                          className={`relative rounded-xl overflow-hidden border-2 aspect-square transition-all ${sel ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-200 dark:border-slate-700 opacity-70 hover:opacity-100'}`} title={ph.nama}>
                          <img src={photoDisplaySrc(ph)} alt={ph.nama} className="w-full h-full object-cover" loading="lazy" />
                          {sel && <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] flex items-center justify-center">✓</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-500/20 bg-emerald-50/30 dark:bg-emerald-500/5 p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">Auto Produktivitas Setelah Presensi</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Otomatis jalankan 1-3 produktivitas setelah presensi sukses.</p>
                  </div>
                  <div className="flex gap-2">
                    {(presetForm.autoProduktifitas || []).length > 0 && <Btn variant="ghost" onClick={() => void fetchTupoksiForPreset()} disabled={loadingTupoksi}><Download className={`w-4 h-4 ${loadingTupoksi ? 'animate-pulse' : ''}`} />Muat Tupoksi</Btn>}
                    <Btn variant="primary" onClick={() => setPresetForm((f: any) => ({ ...f, autoProduktifitas: [...(f.autoProduktifitas || []), { tipe: 'mulai_tupoksi', idTupoksi: '', namaTupoksi: '', tugas: '', keterangan: '' }].slice(0,3) }))} disabled={(presetForm.autoProduktifitas || []).length >= 3}><Plus className="w-4 h-4" />Tambah</Btn>
                  </div>
                </div>
                {(presetForm.autoProduktifitas || []).length === 0 ? <p className="text-xs text-slate-400 italic">Belum ada auto produktivitas. Tambahkan hingga 3 item.</p> : (
                  <div className="space-y-3">
                    {(presetForm.autoProduktifitas || []).map((ap: any, idx: number) => (
                      <div key={idx} className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800 p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Produktivitas #{idx + 1}</span>
                          <button type="button" className="text-rose-500 text-xs font-semibold hover:underline" onClick={() => setPresetForm((f: any) => ({ ...f, autoProduktifitas: f.autoProduktifitas.filter((_: any, i: number) => i !== idx) }))}>Hapus</button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <Field label="Tipe">
                            <Select value={ap.tipe} onChange={v => setPresetForm((f: any) => { const arr = [...f.autoProduktifitas]; arr[idx] = { ...arr[idx], tipe: v }; return { ...f, autoProduktifitas: arr }; })} options={[{ value: 'mulai_tupoksi', label: 'Mulai Tupoksi' }, { value: 'mulai_non_tupoksi', label: 'Mulai Non-Tupoksi' }]} />
                          </Field>
                          {ap.tipe === 'mulai_tupoksi' ? (
                            <Field label="Pilih Tupoksi">
                              <Select value={ap.idTupoksi || ''} onChange={v => {
                                const opt = tupoksiOptions.find((t: any) => String(t.id_tupoksi || t.id || t.idTupoksi) === String(v));
                                setPresetForm((f: any) => { const arr = [...f.autoProduktifitas]; arr[idx] = { ...arr[idx], idTupoksi: v, namaTupoksi: opt ? String(opt.nama_tupoksi || opt.nama || opt.tugas || opt.deskripsi || '') : arr[idx].namaTupoksi }; return { ...f, autoProduktifitas: arr }; });
                              }} placeholder="Pilih tupoksi..." options={[{ value: '', label: '-- Pilih tupoksi --' }, ...tupoksiOptions.map((t: any, i: number) => { const id = String(t.id_tupoksi || t.id || t.idTupoksi || i); const nm = String(t.nama_tupoksi || t.nama || t.tugas || t.deskripsi || `Tupoksi ${id}`); return { value: id, label: nm }; })]} searchable />
                            </Field>
                          ) : (
                            <Field label="Nama Tugas"><TextInput value={ap.tugas || ''} onChange={e => setPresetForm((f: any) => { const arr = [...f.autoProduktifitas]; arr[idx] = { ...arr[idx], tugas: e.target.value }; return { ...f, autoProduktifitas: arr }; })} placeholder="Tugas non-tupoksi" /></Field>
                          )}
                          {ap.tipe === 'mulai_tupoksi' && <>
                            <Field label="ID Tupoksi"><TextInput value={ap.idTupoksi || ''} onChange={e => setPresetForm((f: any) => { const arr = [...f.autoProduktifitas]; arr[idx] = { ...arr[idx], idTupoksi: e.target.value }; return { ...f, autoProduktifitas: arr }; })} /></Field>
                            <Field label="Nama Tupoksi"><TextInput value={ap.namaTupoksi || ''} onChange={e => setPresetForm((f: any) => { const arr = [...f.autoProduktifitas]; arr[idx] = { ...arr[idx], namaTupoksi: e.target.value }; return { ...f, autoProduktifitas: arr }; })} /></Field>
                          </>}
                          <div className={ap.tipe === 'mulai_tupoksi' ? 'md:col-span-2' : ''}>
                            <Field label="Keterangan"><TextInput value={ap.keterangan || ''} onChange={e => setPresetForm((f: any) => { const arr = [...f.autoProduktifitas]; arr[idx] = { ...arr[idx], keterangan: e.target.value }; return { ...f, autoProduktifitas: arr }; })} placeholder="Keterangan (opsional)" /></Field>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {presetKind === 'produktifitas' && (
            <div className="space-y-4 rounded-2xl border border-slate-200 dark:border-slate-700/60 bg-slate-50/40 dark:bg-slate-900/20 p-4">
              {presetForm.prodTipe === 'mulai_tupoksi' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Field label="Muat Tupoksi dari Akun">
                    <Btn variant="ghost" onClick={() => void fetchTupoksiForPreset()} disabled={loadingTupoksi}><Download className={`w-4 h-4 ${loadingTupoksi ? 'animate-pulse' : ''}`} />{loadingTupoksi ? 'Memuat...' : 'Muat Tupoksi'}</Btn>
                  </Field>
                  <Field label="Pilih Tupoksi">
                    <Select value={presetForm.idTupoksi || ''} onChange={v => {
                      const opt = tupoksiOptions.find((t: any) => String(t.id_tupoksi || t.id || t.idTupoksi) === String(v));
                      setPresetForm((f: any) => ({ ...f, idTupoksi: v, namaTupoksi: opt ? String(opt.nama_tupoksi || opt.nama || opt.tugas || opt.deskripsi || '') : f.namaTupoksi }));
                    }} placeholder="Pilih tupoksi..." options={[{ value: '', label: '-- Pilih tupoksi --' }, ...tupoksiOptions.map((t: any, i: number) => { const id = String(t.id_tupoksi || t.id || t.idTupoksi || i); const nm = String(t.nama_tupoksi || t.nama || t.tugas || t.deskripsi || `Tupoksi ${id}`); return { value: id, label: nm }; })]} searchable />
                  </Field>
                  <Field label="ID Tupoksi"><TextInput value={presetForm.idTupoksi || ''} onChange={e => setPresetForm((f: any) => ({ ...f, idTupoksi: e.target.value }))} /></Field>
                  <Field label="Nama Tupoksi"><TextInput value={presetForm.namaTupoksi || ''} onChange={e => setPresetForm((f: any) => ({ ...f, namaTupoksi: e.target.value }))} /></Field>
                </div>
              ) : (
                <Field label="Nama Tugas Non-Tupoksi"><TextInput value={presetForm.tugas || ''} onChange={e => setPresetForm((f: any) => ({ ...f, tugas: e.target.value }))} placeholder="Contoh: Rapat koordinasi" /></Field>
              )}
              <Field label="Keterangan"><TextArea value={presetForm.keterangan || ''} onChange={e => setPresetForm((f: any) => ({ ...f, keterangan: e.target.value }))} rows={3} placeholder="Keterangan (opsional)" /></Field>
            </div>
          )}

          <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200"><input type="checkbox" checked={!!presetForm.aktif} onChange={e => setPresetForm((f: any) => ({ ...f, aktif: e.target.checked }))} className="accent-blue-600" />Preset aktif</label>
        </div>
      </Modal>
    </div>
  );
}
