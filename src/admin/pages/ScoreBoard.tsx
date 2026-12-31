import { useEffect, useRef, useState } from 'react';
import { adminApi, lookupRows, readRow } from '../lib/api';
import AdminPage from '../components/AdminPage';
import Board, { BoardButton, BoardCell, dayKey, exportBoard, thisYear, useBoardRows, useInstansi, YEARS } from '../components/Board';
import Icon from '../components/Icon';
import { Autocomplete, Select, TextInput } from '../components/inputs';
import { Alert, Button, Modal } from '../components/ui';
import { confirmDelete, toast, toastError } from '../lib/feedback';
import { BULAN } from '../lib/format';
import { useAccess } from '../lib/session';
import type { Row } from '../types';
import SkpImport from './SkpImport';

const GREEN = 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300';
const GRAY = 'border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-600 dark:bg-slate-700/40 dark:text-slate-400';
const RED = 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300';
const AMBER = 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300';

type Column = { key: string; label: string; year: number; month?: number };

const SKP = {
  path: '/absensi/skor-skp', endpoint: '/absensi/skor-skp', options: '/skp-tpp/all', idKey: 'idSkpTpp', icon: 'chart-box-outline',
  title: 'Data Skor SKP', description: 'Kelola skor kinerja pegawai untuk setiap tahun penilaian.', heading: 'Skor Pegawai', noun: 'Skor SKP',
  empty: ['Data skor SKP tidak ditemukan', 'Ubah filter atau gunakan Import Excel untuk menambahkan data.'],
} as const;
const HUKUMAN = {
  path: '/absensi/skor-hukuman', endpoint: '/absensi/skor-hukuman', options: '/hukuman-tpp/all', idKey: 'idHukumanTpp', icon: 'gavel',
  title: 'Data Skor Hukuman', description: 'Pantau dan kelola skor hukuman pegawai setiap bulan.', heading: 'Skor Hukuman Pegawai', noun: 'Skor hukuman',
  empty: ['Data skor hukuman tidak ditemukan', 'Coba ubah tahun, instansi, atau kata kunci pencarian.'],
} as const;

export const SkorSkpPage = () => <AdminPage section="Absensi" title={SKP.title}><ScoreBoard config={SKP} /></AdminPage>;
export const SkorHukumanPage = () => <AdminPage section="Absensi" title={HUKUMAN.title}><ScoreBoard config={HUKUMAN} /></AdminPage>;

const topRange = (row: Row) => Math.max(Number(row.rangeMulai ?? 0), Number(row.rangeAkhir ?? 0));

function ScoreBoard({ config }: { config: typeof SKP | typeof HUKUMAN }) {
  const skp = config === SKP;
  const access = useAccess(config.path);
  const instansi = useInstansi();
  const [year, setYear] = useState(String(thisYear));
  const [options, setOptions] = useState<Row[]>([]);
  const [editing, setEditing] = useState<{ row: Row; column: Column } | null>(null);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const rows = useBoardRows(config.endpoint, { tahun: Number(year), kodeInstansi: instansi.value || undefined });
  useEffect(() => { lookupRows(config.options).then(setOptions, toastError); }, [config]);

  const columns: Column[] = skp
    ? Array.from({ length: 10 }, (_, index) => ({ key: dayKey(index + 1), label: String(Number(year) + index), year: Number(year) + index }))
    : BULAN.map((name, index) => ({ key: dayKey(index + 1), label: name === 'Agustus' ? 'Agu' : name.slice(0, 3), year: Number(year), month: index + 1 }));
  const range = skp ? `${year}–${Number(year) + 9}` : year;
  const when = (column: Column) => column.month ? `bulan ${BULAN[column.month - 1]}` : `tahun ${column.year}`;
  const cellPath = (row: Row, column: Column) => `${config.endpoint}/pegawai/${row.id}/${column.year}${column.month ? `/${column.month}` : ''}`;
  const canEdit = access.can('CREATE') || access.can('UPDATE');

  const remove = async (row: Row, column: Column) => {
    if (!await confirmDelete(undefined, { title: skp ? 'Hapus Skor SKP?' : 'Hapus Skor Hukuman?', text: `Anda yakin ingin menghapus ${skp ? 'skor SKP' : 'skor hukuman'} "${row.nama}" untuk ${when(column)}?` })) return;
    try {
      await adminApi({ path: cellPath(row, column), method: 'DELETE' });
      toast(`${config.noun} berhasil dihapus`);
      rows.reload();
    } catch (error) { toastError(error); }
  };
  const exportExcel = async () => {
    setExporting(true);
    try { await exportBoard({ rows, filename: `${skp ? 'skor_skp' : 'skor_hukuman'}_${year}`, sheetName: skp ? `${year}-${Number(year) + 9}` : year, heading: [config.title.toUpperCase(), instansi.name || 'Semua Instansi', `Periode: ${range}`], columns, numeric: true }); }
    catch (error) { toastError(error, 'Export Excel gagal'); } finally { setExporting(false); }
  };
  const legend = [['Tidak ada skor', GRAY], ['Skor 1–50', AMBER], ['Skor di atas 50', RED]] as const;

  return <>
    <Board icon={config.icon} title={config.title} description={config.description} heading={`${config.heading} ${range}`} subheading={`${rows.total} pegawai ditemukan. Klik nilai pada tabel untuk mengubah skor.`}
      tools={<>
        {skp && access.can('CREATE') && <BoardButton icon="file-import-outline" label={options.length ? 'Import Skor SKP dari Excel' : 'Master SKP TPP belum tersedia'} disabled={!options.length} onClick={() => setImporting(true)} />}
        {access.excel && <BoardButton icon="file-excel-outline" label="Export Excel" busy={exporting} disabled={!rows.items.length} onClick={() => void exportExcel()} />}
      </>}
      period={<div className="lg:col-span-2"><Select value={year} options={YEARS} clearable={false} placeholder="Tahun" onChange={setYear} /></div>}
      instansi={instansi} instansiPlaceholder="Semua Instansi" instansiSpan="lg:col-span-6" searchSpan="lg:col-span-4" rows={rows} columns={columns} cellWidth={skp ? 'w-20' : 'w-16'} nameWidth="sm:w-64" emptyIcon={config.icon} empty={[...config.empty]}
      aside={skp ? rows.items.length > 0 && <span className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs text-slate-600 dark:bg-slate-700/60 dark:text-slate-300"><Icon name="gesture-swipe-horizontal" size="sm" /> Geser untuk melihat tahun lainnya</span>
        : <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">{legend.map(([label, className]) => <span key={label} className="flex items-center gap-1.5"><span className={`h-3 w-3 rounded border ${className}`} />{label}</span>)}</div>}
      cell={(row, _, index) => {
        const column = columns[index];
        const value = Number(row[column.key] || 0);
        const className = skp ? value > 0 ? GREEN : GRAY : value > 50 ? RED : value > 0 ? AMBER : GRAY;
        return <BoardCell value={String(value)} className={`h-9 text-sm ${className}`} label={`Edit skor ${row.nama} ${when(column)}`} editLabel="Edit Skor" deleteLabel="Hapus Skor" onEdit={canEdit ? () => setEditing({ row, column }) : undefined} onDelete={value > 0 && access.can('DELETE') ? () => void remove(row, column) : undefined} />;
      }} />
    {editing && <ScoreModal config={config} skp={skp} {...editing} options={options} path={cellPath(editing.row, editing.column)} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); rows.reload(); }} />}
    {importing && <SkpImport year={Number(year)} kodeInstansi={instansi.value} options={options} onClose={() => setImporting(false)} onDone={rows.reload} />}
  </>;
}

function ScoreModal({ config, skp, row, column, options, path, onClose, onSaved }: { config: typeof SKP | typeof HUKUMAN; skp: boolean; row: Row; column: Column; options: Row[]; path: string; onClose: () => void; onSaved: () => void }) {
  const [chosen, setChosen] = useState('');
  const [origin, setOrigin] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const pathRef = useRef(path);
  useEffect(() => {
    let active = true;
    readRow(pathRef.current).then(current => {
      if (!active) return;
      setChosen(String(current[config.idKey] || ''));
      if (current.lanjutan) setOrigin(String(current.asal || 'bulan sebelumnya'));
    }, () => undefined).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [config]);
  const option = options.find(item => String(item.id) === chosen);
  const sorted = skp ? [...options].sort((a, b) => Number(b.skor ?? 0) - Number(a.skor ?? 0) || topRange(b) - topRange(a)) : options;
  const save = async () => {
    setSaving(true);
    try {
      await adminApi({ path: config.endpoint, method: 'POST', payload: skp
        ? { idPegawai: row.id, tahun: column.year, skp: Number(option?.skor || 0), idSkpTpp: chosen }
        : { idPegawai: row.id, tahun: column.year, bulan: column.month, masaBerlaku: Number(option?.masaBerlaku || 0), idHukumanTpp: chosen } });
      toast(`${config.noun} berhasil disimpan`);
      onSaved();
    } catch (error) { toastError(error); } finally { setSaving(false); }
  };
  const fixed = () => undefined;
  return (
    <Modal open persistent size="lg" title={skp ? 'Edit Skor SKP' : 'Edit Skor Hukuman'} onClose={onClose} footer={<><Button color="secondary" onClick={onClose}>Batal</Button><Button loading={saving} disabled={!chosen || loading || !!origin} onClick={() => void save()}>Simpan</Button></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextInput className="sm:col-span-2" label="Pegawai" disabled value={`${row.nama} / ${row.nip}`} onChange={fixed} />
        <TextInput label="Tahun" disabled value={String(column.year)} onChange={fixed} />
        {skp ? <TextInput label="Skor" disabled value={option ? String(option.skor ?? 0) : ''} onChange={fixed} /> : <TextInput label="Bulan" disabled value={BULAN[(column.month || 1) - 1]} onChange={fixed} />}
        <div className="sm:col-span-2"><Autocomplete label={skp ? 'Jenis Skor' : 'Hukuman'} required value={chosen} disabled={loading || !!origin} placeholder={loading ? 'Memuat...' : skp ? 'Pilih Jenis Skor' : 'Pilih Hukuman'} onChange={setChosen}
          options={sorted.map(item => ({ value: String(item.id), label: skp ? String(item.keterangan || item.nama || '-') : `${item.nama || '-'} (${item.skor ?? 0} → ${item.masaBerlaku ?? 0} bulan)` }))} /></div>
        {origin && <div className="sm:col-span-2"><Alert type="warning">Bulan ini lanjutan dari hukuman yang dijatuhkan pada {origin}. Ubah atau hapus lewat bulan tersebut.</Alert></div>}
      </div>
    </Modal>
  );
}
