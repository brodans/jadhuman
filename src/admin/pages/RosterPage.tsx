import { useEffect, useMemo, useState } from 'react';
import { adminApi, listRows, lookupRows, messageOf, readRow } from '../lib/api';
import AdminPage from '../components/AdminPage';
import Board, { BoardButton, BoardCell, dayKey, exportBoard, thisYear, useBoardRows, useInstansi, YEARS } from '../components/Board';
import Icon from '../components/Icon';
import { Autocomplete, Select, TextInput, type Choice } from '../components/inputs';
import { Button, Modal } from '../components/ui';
import { confirmAction, confirmDelete, toast, toastError } from '../lib/feedback';
import { BULAN, formatDate, today } from '../lib/format';
import { useAccess } from '../lib/session';
import type { Row } from '../types';
import GenerateShift, { type Mode, type RosterPlan } from './GenerateShift';

const ENDPOINT = '/absensi/roster';
const TITLE = 'Data Roster (Sistem Shift)';
const MONTHS: Choice[] = BULAN.map((label, index) => ({ value: String(index + 1).padStart(2, '0'), label }));

export const shiftChoices = (rows: Row[]): Choice[] => rows.map(row => ({ value: String(row.id), label: [row.nama, row.label || row.kode ? `(${row.label || row.kode})` : ''].filter(Boolean).join(' ') }));
const saveGenerate = async (period: string, idLokasi: string, mode: Mode, plans: { entitas: { id: unknown; nama: unknown }; listHari: { tanggal: number; jenisRoster: { id: unknown; nama: unknown } }[] }[]) => {
  const reply = await adminApi({ path: `${ENDPOINT}/post-roster-generate/${period}/${idLokasi || 'null'}/individu/${mode.toLowerCase()}`, method: 'POST', payload: plans, timeoutMs: 180_000 });
  return String((reply as { status?: unknown } | null)?.status || '');
};

export default function RosterPage() {
  return <AdminPage section="Absensi" title={TITLE}><RosterBoard /></AdminPage>;
}

function RosterBoard() {
  const access = useAccess('/absensi/roster');
  const instansi = useInstansi();
  const [year, setYear] = useState(String(thisYear));
  const [month, setMonth] = useState(today().slice(5, 7));
  const [shifts, setShifts] = useState<Row[]>([]);
  const [editing, setEditing] = useState<{ row: Row; date: string } | null>(null);
  const [copying, setCopying] = useState<Row | null>(null);
  const [applying, setApplying] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const period = `${year}-${month}`;
  const dayCount = new Date(Number(year), Number(month), 0).getDate();
  const columns = useMemo(() => Array.from({ length: dayCount }, (_, index) => ({ key: dayKey(index + 1), label: String(index + 1).padStart(2, '0') })), [dayCount]);
  const rows = useBoardRows(ENDPOINT, instansi.value ? { tahun: year, bulan: month, kodeUnor: instansi.value } : null);
  const monthName = BULAN[Number(month) - 1];
  useEffect(() => { lookupRows('/jenis-roster/all').then(setShifts, toastError); }, []);
  const ownShifts = useMemo(() => shifts.filter(row => !row.kodeInstansi || row.kodeInstansi === instansi.value), [shifts, instansi.value]);
  const canEdit = access.can('CREATE') || access.can('UPDATE');

  const removeDay = async (row: Row, day: string) => {
    const date = `${period}-${day}`;
    if (!await confirmDelete(undefined, { title: 'Hapus Roster?', text: `Hapus roster "${row.nama}" untuk tanggal ${formatDate(date)}?` })) return;
    try { await adminApi({ path: `${ENDPOINT}/${row.id}/${date}`, method: 'DELETE' }); toast('Roster berhasil dihapus'); rows.reload(); } catch (error) { toastError(error); }
  };
  const removeMonth = async (row: Row) => {
    if (!await confirmDelete(undefined, { title: 'Hapus Shift Sebulan?', text: `Anda yakin untuk menghapus penugasan tahun ${year} bulan ${monthName} milik ${row.nama}?` })) return;
    try { toast(messageOf(await adminApi({ path: `${ENDPOINT}/delete-sebulan/${row.id}/${period}/null/individu`, method: 'DELETE' }), 'Roster sebulan berhasil dihapus')); rows.reload(); } catch (error) { toastError(error); }
  };
  const copyLastMonth = async (mode: Mode) => {
    if (!copying || !await confirmAction('Terapkan Roster Bulan Lalu?', `Roster ${copying.nama} akan diisi dari roster bulan sebelumnya.`)) return;
    setApplying(true);
    try {
      const last = new Date(Date.UTC(Number(year), Number(month) - 2, 1)).toISOString().slice(0, 7);
      const reply = await adminApi({ path: `${ENDPOINT}/get-roster-sebulan/${copying.id}/${last}/null/individu` }) as { content?: Row[]; data?: { content?: Row[] } } | null;
      const content = reply?.content || reply?.data?.content || [];
      const source = (day: number): Row | undefined => {
        if (mode === 'Harian') return content[day - 1];
        const start = content.findIndex(item => item.tanggal && new Date(String(item.tanggal)).getDay() === 0);
        const week = start >= 0 ? content.slice(start, start + 7) : [];
        if (week.length < 7) throw new Error('Roster bulan lalu tidak memuat satu minggu penuh');
        return week[new Date(Number(year), Number(month) - 1, day).getDay()];
      };
      const listHari = !content.length ? [] : columns.flatMap((_, index) => {
        const id = source(index + 1)?.idJenisRoster;
        return id ? [{ tanggal: index + 1, jenisRoster: { id, nama: null } }] : [];
      });
      if (!listHari.length) return toast('Roster bulan lalu tidak ditemukan', 'warning');
      toast(await saveGenerate(period, String(content[0]?.idLokasi || ''), mode, [{ entitas: { id: copying.id, nama: null }, listHari }]) || 'Roster berhasil diterapkan');
      setCopying(null);
      rows.reload();
    } catch (error) { toastError(error); } finally { setApplying(false); }
  };
  const exportExcel = async () => {
    setExporting(true);
    try { await exportBoard({ rows, filename: `roster_${period}`, sheetName: `${monthName} ${year}`, heading: [TITLE.toUpperCase(), instansi.name, `Periode: ${monthName} ${year}`], columns, numeric: false }); }
    catch (error) { toastError(error, 'Export Excel gagal'); } finally { setExporting(false); }
  };
  const generate = async (plan: RosterPlan) => {
    try { toast(await saveGenerate(period, plan.idLokasi, plan.mode, plan.list) || 'Roster berhasil digenerate'); setGenerating(false); rows.reload(); } catch (error) { toastError(error); }
  };

  return <>
    <Board icon="calendar-clock-outline" title={TITLE} description="Atur jadwal shift pegawai per bulan dengan cepat dan terstruktur."
      heading={`Jadwal ${monthName} ${year}`} subheading={instansi.value ? `${rows.total} pegawai ditemukan. Klik sel tanggal untuk mengubah shift.` : 'Data akan tampil setelah instansi dipilih.'} blocked={instansi.value ? undefined : 'Pilih Instansi, Bulan, dan Tahun untuk menampilkan roster.'}
      tools={<>
        {canEdit && <button type="button" disabled={!instansi.value} title={instansi.value ? 'Generate Shift Individu' : 'Pilih instansi terlebih dahulu'} onClick={() => setGenerating(true)} className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-primary-700 shadow-sm transition hover:bg-primary-50 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"><Icon name="cog-play-outline" size="lg" /> Generate Shift</button>}
        {access.excel && <BoardButton icon="file-excel-outline" label="Export Excel" busy={exporting} disabled={!rows.items.length} onClick={() => void exportExcel()} />}
      </>}
      period={<><div className="lg:col-span-2"><Select value={year} options={YEARS} clearable={false} placeholder="Tahun" onChange={setYear} /></div><div className="lg:col-span-2"><Select value={month} options={MONTHS} clearable={false} placeholder="Bulan" onChange={setMonth} /></div></>}
      instansi={instansi} instansiPlaceholder="Pilih Instansi" instansiSpan="lg:col-span-5" searchSpan="lg:col-span-3" rows={rows} columns={columns} cellWidth="w-14" nameWidth="sm:w-60" emptyIcon="database-off" empty={['Data tidak ditemukan', 'Coba ubah instansi, bulan, atau kata kunci pencarian.']}
      aside={rows.items.length > 0 && <span className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs text-slate-600 dark:bg-slate-700/60 dark:text-slate-300"><Icon name="gesture-tap" size="sm" /> Geser tabel untuk melihat tanggal lainnya</span>}
      rowTools={canEdit ? row => <span className="flex shrink-0 items-center gap-0.5 opacity-0 transition focus-within:opacity-100 group-hover/row:opacity-100 max-sm:opacity-100">
        <button type="button" title="Terapkan Shift Bulan Lalu" aria-label={`Terapkan shift bulan lalu untuk ${row.nama}`} onClick={() => setCopying(row)} className="flex h-7 w-7 items-center justify-center rounded-md text-blue-600 hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-blue-950/40"><Icon name="history" size="lg" /></button>
        {access.can('DELETE') && <button type="button" title="Hapus Shift Sebulan" aria-label={`Hapus shift sebulan ${row.nama}`} onClick={() => void removeMonth(row)} className="flex h-7 w-7 items-center justify-center rounded-md text-red-600 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/40"><Icon name="delete-sweep-outline" size="lg" /></button>}
      </span> : undefined}
      cell={(row, column) => {
        const value = String(row[column.key] || '');
        const color = value ? shifts.find(shift => (shift.label || shift.kode) === value)?.warna : undefined;
        return <BoardCell value={value || '-'} style={color ? { background: String(color) } : undefined} className="h-8 border-slate-200/60 text-xs text-slate-800 dark:border-slate-600/60 dark:text-slate-100" label={`Edit roster ${row.nama} tanggal ${column.label}`} editLabel="Edit Roster" deleteLabel="Hapus" onEdit={canEdit ? () => setEditing({ row, date: `${period}-${column.label}` }) : undefined} onDelete={value && access.can('DELETE') ? () => void removeDay(row, column.label) : undefined} />;
      }} />
    {editing && <RosterModal {...editing} kodeInstansi={instansi.value} shifts={shifts} own={ownShifts} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); rows.reload(); }} />}
    {copying && (
      <Modal open title="Terapkan Shift Bulan Lalu" onClose={() => setCopying(null)} footer={<Button color="secondary" disabled={applying} onClick={() => setCopying(null)}>Batal</Button>}>
        <p className="text-sm text-slate-600 dark:text-slate-300">Salin roster bulan lalu milik {String(copying.nama)} ke bulan yang sedang ditampilkan. Pilih pola penyalinan:</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">{([['Harian', 'calendar-today', 'Salin jenis shift tanggal 1, 2, 3, ... persis seperti bulan lalu.'], ['Mingguan', 'calendar-week', 'Ulangi pola satu minggu (Minggu-Sabtu) dari bulan lalu sesuai hari.']] as const).map(([mode, icon, text]) => <button key={mode} type="button" disabled={applying} onClick={() => void copyLastMonth(mode)} className="rounded-xl border border-slate-200 p-4 text-left transition hover:border-primary-400 hover:bg-primary-50/50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-primary-950/30"><span className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100"><Icon name={icon} size="lg" className="text-primary-500" /> {mode}</span><span className="mt-1 block text-xs leading-relaxed text-slate-500">{text}</span></button>)}</div>
      </Modal>
    )}
    {generating && <GenerateShift year={Number(year)} month={Number(month)} kodeInstansi={instansi.value} shifts={ownShifts} onSave={generate} onClose={() => setGenerating(false)} />}
  </>;
}

function RosterModal({ row, date, kodeInstansi, shifts, own, onClose, onSaved }: { row: Row; date: string; kodeInstansi: string; shifts: Row[]; own: Row[]; onClose: () => void; onSaved: () => void }) {
  const [shift, setShift] = useState('');
  const [place, setPlace] = useState('');
  const [visit, setVisit] = useState(false);
  const [places, setPlaces] = useState<Choice[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { id } = row;
  useEffect(() => {
    let active = true;
    listRows('/instansi-lokasi/all', { kodeInstansi }).then(({ items }) => { if (active) setPlaces(items.filter(item => item.idLokasi).map(item => ({ value: String(item.idLokasi), label: String(item.namaLokasi || item.idLokasi) }))); }, () => undefined);
    readRow(`${ENDPOINT}/get/${date}/${id}`).then(current => {
      if (!active) return;
      setShift(String(current.idJenisRoster || ''));
      setPlace(String(current.idLokasi || ''));
      setVisit(!!current.adaKunjungan);
    }, () => undefined).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, date, kodeInstansi]);
  // Shift milik instansi lain tetap ditampilkan bila sedang dipakai pada tanggal ini.
  const options = shiftChoices([...own, ...shifts.filter(item => String(item.id) === shift && !own.includes(item))]);
  const save = async () => {
    setSaving(true);
    try {
      await adminApi({ path: ENDPOINT, method: 'POST', payload: { idPegawai: id, tanggal: date, idJenisRoster: shift, idLokasi: place || null, adaKunjungan: visit } });
      toast('Roster berhasil disimpan');
      onSaved();
    } catch (error) { toastError(error); } finally { setSaving(false); }
  };
  return (
    <Modal open persistent size="lg" title={`Edit Roster ${formatDate(date)}`} onClose={onClose} footer={<><Button color="secondary" onClick={onClose}>Batal</Button><Button loading={saving} disabled={!shift || loading} onClick={() => void save()}>Simpan</Button></>}>
      <div className="grid grid-cols-1 gap-4">
        <TextInput label="Pegawai" disabled value={`${row.nama} / ${row.nip}`} onChange={() => undefined} />
        <TextInput label="Tanggal" disabled value={formatDate(date)} onChange={() => undefined} />
        <Autocomplete label="Jenis Shift" required disabled={loading} value={shift} options={options} placeholder={loading ? 'Memuat...' : 'Pilih Jenis Shift'} onChange={setShift} />
        <Autocomplete label="Lokasi" disabled={loading} value={place} options={places} placeholder={loading ? 'Memuat...' : 'Pilih Lokasi'} onChange={setPlace} />
      </div>
    </Modal>
  );
}
