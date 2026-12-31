import { useCallback, useEffect, useState } from 'react';
import { adminApi, listRows, unwrap } from '../lib/api';
import AdminPage from '../components/AdminPage';
import { thisYear, useInstansi } from '../components/Board';
import Icon from '../components/Icon';
import { Autocomplete, Select, TextInput } from '../components/inputs';
import { Alert, Button, EmptyRow, HeaderButton, Modal, Panel, SkeletonRows, TableFooter, tdClass, thClass, useSlow } from '../components/ui';
import { toast, toastError } from '../lib/feedback';
import { BULAN, today } from '../lib/format';
import { columnTable, number, rowsOf, type ReportColumn } from '../reports/model';
import { headerHtml, openPreviewTab, tableHtml, writePreview } from '../reports/print';
import { TPP_COLUMNS, tppTable } from '../reports/reports';
import { useAccess, useScope } from '../lib/session';
import type { Row } from '../types';

const ENDPOINT = '/absensi/posting';
const MONTHS = BULAN.map((label, index) => ({ value: String(index + 1).padStart(2, '0'), label }));
const CHECKLIST = ['Input Kendala Teknis Kehadiran sudah selesai.', 'Input Kendala Teknis Aktivitas sudah selesai.', 'Input Dinas Luar, Penugasan, dan Izin/Cuti sudah selesai.', 'Input Kegiatan sudah selesai.'];
const SQUARE = 'h-[42px] w-[42px] shrink-0 !p-0';
const COLUMNS = ['No.', 'Kode Instansi', 'Nama Instansi', 'Tanggal Posting', 'Posting Ke', 'Status', 'Cetak'];
const OPD_COLUMNS: ReportColumn[] = [
  number,
  { key: 'instansi', header: 'INSTANSI', width: 340, align: 'kiri', value: row => String(row.instansi || '') },
  { key: 'uploadKe', header: 'JUMLAH UPLOAD', width: 110, align: 'tengah', value: row => String(row.uploadKe || '') },
  { key: 'tglPosting', header: 'TANGGAL POSTING LAPORAN', width: 190, align: 'tengah', value: row => fullTime(row.tglPosting) },
];
const PRINTED_TPP = TPP_COLUMNS.filter(column => column.header !== 'TANDA TANGAN').map(column => column.header === 'NIP' ? { ...column, width: 89 } : column.header === 'NPWP' ? { ...column, width: 102 } : column);

const pad = (value: number) => String(value).padStart(2, '0');
function fullTime(value: unknown) {
  const date = value ? new Date(String(value)) : null;
  if (!date) return '';
  return Number.isNaN(date.getTime()) ? String(value) : `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export default function PostingPage() {
  return <AdminPage section="Absensi" title="Posting Laporan"><Posting /></AdminPage>;
}

function Posting() {
  const scope = useScope();
  const access = useAccess('/absensi/posting');
  const instansi = useInstansi();
  const [month, setMonth] = useState(today().slice(5, 7));
  const [year, setYear] = useState(String(thisYear));
  const [paging, setPaging] = useState({ page: 1, pageSize: 10 });
  const [data, setData] = useState<{ items: Row[]; total: number }>({ items: [], total: 0 });
  const [loading, setLoading] = useState(false);
  const [version, setVersion] = useState(0);
  const [asking, setAsking] = useState<'' | 'kirim' | 'hapus'>('');
  const [busy, setBusy] = useState('');
  const slow = useSlow(loading);
  const kodeInstansi = instansi.value;
  const tahunBulan = `${year}${month}`;
  const valid = /^\d{6}$/.test(tahunBulan) && !!kodeInstansi;
  const reload = useCallback(() => setVersion(current => current + 1), []);

  useEffect(() => { setPaging(current => current.page === 1 ? current : { ...current, page: 1 }); }, [tahunBulan, kodeInstansi]);
  useEffect(() => {
    if (!valid) { setData({ items: [], total: 0 }); return; }
    let active = true;
    setLoading(true);
    listRows(ENDPOINT, { tahunBulan, kodeInstansi, pageSize: paging.pageSize, pageNumber: paging.page })
      .then(result => { if (active) setData(result); }, error => { if (active) { setData({ items: [], total: 0 }); toastError(error); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [valid, tahunBulan, kodeInstansi, paging, version]);

  const run = async (name: string, task: () => Promise<void>) => { setBusy(name); try { await task(); } catch (error) { toastError(error); } finally { setBusy(''); } };
  const ask = (kind: 'kirim' | 'hapus') => valid ? setAsking(kind) : toast('Mohon isi Bulan dan OPD terlebih dahulu', 'error');
  const post = () => run('kirim', async () => {
    const lock = unwrap(await adminApi({ path: `${ENDPOINT}/lock-button`, params: { kodeInstansi, tahunBulan } }));
    if (lock.tombol === 'hidden') toast('Anda sudah memposting laporan untuk bulan tersebut', 'warning');
    else {
      await adminApi({ path: `${ENDPOINT}/post-laporan`, method: 'POST', payload: { kodeInstansi, tahunBulan }, timeoutMs: 180_000 });
      toast('Laporan sukses terkirim');
      reload();
    }
    setAsking('');
  });
  const remove = () => run('hapus', async () => {
    await adminApi({ path: `${ENDPOINT}/delete-posting`, method: 'DELETE', params: { kodeInstansi, tahunBulan } });
    toast('Hapus posting laporan berhasil');
    setAsking('');
    reload();
  });
  const print = (kind: 'opd' | 'tpp' | 'history', idPostingKe?: unknown) => {
    if (kind !== 'opd' && !valid) return toast('Mohon isi Bulan dan OPD terlebih dahulu', 'warning');
    void run(kind === 'history' ? String(idPostingKe) : kind, async () => {
      const tab = openPreviewTab();
      try {
        const params: Row = kind === 'opd' ? { tahunBulan } : { tahunBulan, kodeInstansi, ...(kind === 'history' ? { idPostingKe } : {}) };
        const reply = await adminApi({ path: `${ENDPOINT}/laporan-${kind}`, params, timeoutMs: 180_000 });
        const report = unwrap(reply);
        if (!rowsOf(report).length) throw new Error('Tidak ada data untuk dicetak');
        const period = `${BULAN[Number(month) - 1].toUpperCase()} ${year}`;
        const title = kind === 'opd' ? 'DAFTAR OPD TELAH MELAKUKAN POSTING LAPORAN' : `DAFTAR ${kind === 'history' ? 'HISTORY ' : ''}LAPORAN TPP YANG SUDAH DI POSTING`;
        const office = String(report.instansi || instansi.name);
        writePreview(tab, {
          title: `${title} - ${period}`, filename: `${kind === 'opd' ? 'Rekap_OPD_Posting' : kind === 'tpp' ? 'Laporan_TPP_Posting' : 'History_Posting'}_${tahunBulan}`,
          header: headerHtml(['PEMERINTAH KABUPATEN PONOROGO', title], [period, ...(kind === 'opd' ? [] : [`SKPD : ${office}`])]),
          body: tableHtml(kind === 'opd' ? columnTable(OPD_COLUMNS, rowsOf(report)) : tppTable(report, PRINTED_TPP)),
          security: kind === 'opd' ? `Semua OPD - ${period}` : office, portrait: kind === 'opd', fontSize: 7,
        });
      } catch (error) { tab.close(); throw error; }
    });
  };

  return (
    <Panel title="Posting Laporan Daftar TPP dan Aktivitas" tools={<HeaderButton icon="refresh" label="Muat Ulang" onClick={reload} />}>
      <div className="mb-5 grid auto-rows-max grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-12">
        <div className="lg:col-span-2"><Select value={month} options={MONTHS} clearable={false} placeholder="Bulan" onChange={setMonth} /></div>
        <div className="lg:col-span-2"><TextInput aria-label="Tahun" type="number" value={year} placeholder="Tahun" onChange={setYear} /></div>
        <div className="sm:col-span-2 lg:col-span-5"><Autocomplete value={kodeInstansi} options={instansi.choices} disabled={instansi.locked} clearable={!instansi.locked} placeholder="Pilih Instansi" onChange={instansi.setValue} /></div>
        <div className="flex items-center justify-end gap-2 sm:col-span-2 lg:col-span-3">
          {access.can('CREATE') && <Button className={SQUARE} icon="send" title="Posting Laporan" aria-label="Posting Laporan" disabled={!kodeInstansi} onClick={() => ask('kirim')} />}
          {scope.allInstansi && access.can('DELETE') && <Button className={SQUARE} variant="outline" color="danger" icon="delete-outline" title="Hapus Posting" aria-label="Hapus Posting" disabled={!kodeInstansi} onClick={() => ask('hapus')} />}
          {access.pdf && <Button className={SQUARE} variant="outline" color="secondary" icon="printer" title="Laporan TPP OPD" aria-label="Laporan TPP OPD" loading={busy === 'tpp'} disabled={!kodeInstansi} onClick={() => print('tpp')} />}
          {access.pdf && scope.allInstansi && <Button className={SQUARE} variant="outline" color="secondary" icon="printer-outline" title="Rekap OPD Posting" aria-label="Rekap OPD Posting" loading={busy === 'opd'} onClick={() => print('opd')} />}
        </div>
      </div>
      <div className="jtl-cards overflow-x-auto border border-slate-200 dark:border-slate-700">
        <table className="w-full min-w-max" aria-busy={loading}>
          <thead className="bg-slate-50 dark:bg-slate-800/50"><tr>{COLUMNS.map((title, index) => <th key={title} className={`${thClass} ${index === 2 ? 'min-w-[280px] text-left' : 'text-center'}`}>{title}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
            {slow && !data.items.length ? <SkeletonRows columns={7} />
              : !data.items.length ? <EmptyRow colSpan={7}>{loading ? 'Memuat data...' : valid ? 'Belum ada posting laporan pada periode dan OPD ini. Tekan tombol Posting Laporan untuk mengirimkannya.' : 'Pilih Bulan, Tahun, dan OPD/Instansi untuk menampilkan riwayat posting.'}</EmptyRow>
              : data.items.map((row, index) => (
                <tr key={String(row.idPostingKe || index)} className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-700/50">
                  <td data-card="hide" className={`${tdClass} text-center`}>{(paging.page - 1) * paging.pageSize + index + 1}.</td>
                  <td data-label="Kode Instansi" className={`${tdClass} text-center`}>{String(row.kodeInstansi || '-')}</td>
                  <td data-label="Nama Instansi" data-card="title" className={tdClass}>{String(row.instansi || '-')}</td>
                  <td data-label="Tanggal Posting" className={`${tdClass} whitespace-nowrap text-center`}>{fullTime(row.tglPosting) || '-'}</td>
                  <td data-label="Posting Ke" className={`${tdClass} text-center`}>{String(row.uploadKe ?? '-')}</td>
                  <td data-label="Status" className={`${tdClass} text-center`}>{row.isDeleted ? <span className="badge-danger">Hapus Posting</span> : row.tglPosting ? <span className="badge-success">Aktif</span> : '-'}</td>
                  <td data-card="actions" className={`${tdClass} text-center`}>{!!row.idPostingKe && <button type="button" title="Cetak Riwayat Posting" aria-label="Cetak Riwayat Posting" disabled={!!busy} onClick={() => print('history', row.idPostingKe)} className="inline-flex h-8 w-8 items-center justify-center rounded-md text-primary-600 hover:bg-primary-50 disabled:opacity-50 dark:hover:bg-primary-950/40"><Icon name={busy === String(row.idPostingKe) ? 'loading' : 'printer'} size="lg" /></button>}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400"><span className="badge-danger">Hapus Posting</span> : Posting telah dihapus</p>
      <TableFooter page={paging.page} pageSize={paging.pageSize} total={data.total} sizes={[10, 25, 50, 100]} onPage={page => setPaging({ ...paging, page })} onPageSize={pageSize => setPaging({ page: 1, pageSize })} />

      <Modal open={asking === 'kirim'} title="Konfirmasi Posting" size="lg" onClose={() => setAsking('')} footer={<><Button color="secondary" disabled={!!busy} onClick={() => setAsking('')}>Kembali</Button><Button icon="send" loading={busy === 'kirim'} onClick={() => void post()}>Kirim</Button></>}>
        <p className="text-base font-semibold text-slate-800 dark:text-slate-100">Sebelum memposting laporan, pastikan:</p>
        <ol className="my-4 space-y-2">{CHECKLIST.map((item, index) => <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-50 text-xs font-bold text-primary-600 dark:bg-primary-950/40 dark:text-primary-300">{index + 1}</span><span className="leading-6">{item}</span></li>)}</ol>
        <Alert type="warning">Data yang sudah terkirim tidak bisa dikirimkan kembali.</Alert>
      </Modal>
      <Modal open={asking === 'hapus'} title="Hapus Posting Laporan" size="md" onClose={() => setAsking('')} footer={<><Button color="secondary" disabled={!!busy} onClick={() => setAsking('')}>Kembali</Button><Button color="danger" loading={busy === 'hapus'} onClick={() => void remove()}>Hapus</Button></>}>
        <div className="flex flex-col items-center gap-3 py-2 text-center"><Icon name="alert-outline" size={48} className="text-red-500" /><p className="text-base font-semibold text-slate-800 dark:text-slate-100">Apakah Anda yakin akan menghapus posting laporan TPP dan Aktivitas di unit kerja tersebut?</p></div>
      </Modal>
    </Panel>
  );
}
