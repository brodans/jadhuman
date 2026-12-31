import { useState } from 'react';
import { adminApi, errorMessage, listRows, runLimited } from '../lib/api';
import Icon from '../components/Icon';
import { Button, FileDrop, Modal } from '../components/ui';
import { createWorkbook, readSheet, saveWorkbook } from '../lib/excel';
import { toast, toastError } from '../lib/feedback';
import type { IconName } from '../data/icons';
import type { Row } from '../types';

type Line = { row: number; nip: string; namaExcel: string; skor: number | null; idPegawai: unknown; namaPegawai: string; idSkpTpp: unknown; warning: string; error: string; saved: boolean };

const MAX_ROWS = 500;
const plain = (value: unknown) => String(value ?? '').trim().toLocaleLowerCase('id-ID').replace(/\s+/g, ' ');
const digits = (value: unknown) => String(value ?? '').replace(/\D/g, '');
const lineState = (line: Line): { icon: IconName; text: string; className: string } => line.error ? { icon: 'close-circle', text: line.error, className: 'font-semibold text-red-700 dark:text-red-200' }
  : line.saved ? { icon: 'check-all', text: 'Sudah disimpan', className: 'text-emerald-700 dark:text-emerald-300' }
  : line.warning ? { icon: 'alert-outline', text: line.warning, className: 'text-amber-700 dark:text-amber-300' }
  : { icon: 'check-circle', text: 'Pegawai ditemukan', className: 'text-emerald-700 dark:text-emerald-300' };
const lineTone = (line: Line) => line.error ? 'border-red-400 bg-red-100 text-red-900 dark:border-red-700 dark:bg-red-950/50 dark:text-red-100' : line.warning ? 'border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/20' : 'border-slate-200 dark:border-slate-700';

/** Impor skor SKP: berkas dibaca di browser, NIP dicocokkan ke database, lalu disimpan baris demi baris. */
export default function SkpImport({ year, kodeInstansi, options, onClose, onDone }: { year: number; kodeInstansi: string; options: Row[]; onClose: () => void; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [lines, setLines] = useState<Line[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [making, setMaking] = useState(false);

  const template = async () => {
    setMaking(true);
    try {
      const workbook = await createWorkbook();
      const sheet = workbook.addWorksheet('Data SKP', { views: [{ state: 'frozen', ySplit: 1 }] });
      sheet.columns = [{ header: 'NIP', width: 24 }, { header: 'Nama', width: 36 }, { header: 'Skor', width: 14 }];
      sheet.getColumn(1).numFmt = '@';
      sheet.getRow(1).eachCell(cell => {
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF16A34A' } };
      });
      const guide = workbook.addWorksheet('Petunjuk');
      guide.getColumn(1).width = 90;
      guide.addRows([[`Template Import Skor SKP Tahun ${year}`], ['Isi data pada sheet "Data SKP" mulai baris kedua.'], ['Kolom NIP harus berformat teks agar 18 digit NIP tidak berubah.'], ['Kolom Nama dipakai sebagai pembanding; pencocokan pegawai menggunakan NIP.'], [`Skor yang tersedia: ${options.map(item => Number(item.skor)).filter(Number.isFinite).join(', ') || '-'}`]]);
      guide.getCell('A1').font = { bold: true, size: 14 };
      await saveWorkbook(workbook, `template-import-skor-skp-${year}`);
    } catch (error) { toastError(error, 'Gagal membuat template Excel'); } finally { setMaking(false); }
  };

  const check = async (line: Line): Promise<Line> => {
    const problems: string[] = [];
    if (!line.nip) problems.push('NIP wajib diisi.');
    if (line.skor === null) problems.push('Skor harus berupa angka.');
    const option = options.find(item => line.skor !== null && Number(item.skor) === line.skor);
    if (line.skor !== null && !option) problems.push(`Skor ${line.skor} tidak tersedia pada Master SKP TPP.`);
    const next: Line = { ...line, idSkpTpp: option?.id ?? null };
    if (line.nip) {
      try {
        const { items } = await listRows('/pegawai', { q: line.nip, search: line.nip, pageNumber: 1, page: 1, pageSize: 20, kodeInstansi: kodeInstansi || undefined });
        const person = items.find(item => digits(item.nip) === line.nip);
        if (person) {
          next.idPegawai = person.id;
          next.namaPegawai = String(person.nama || '');
          if (line.namaExcel && plain(line.namaExcel) !== plain(next.namaPegawai)) next.warning = 'Nama di Excel berbeda dengan nama pada database.';
        } else problems.unshift('NIP tidak ditemukan pada database pegawai.');
      } catch { problems.unshift('Pemeriksaan NIP ke database gagal.'); }
    }
    return { ...next, error: problems.join(' ') };
  };
  const preview = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const read = await readSheet(file, ['NIP', 'Nama', 'Skor'], ['NIP', 'Nama', 'Skor'], 'Data SKP');
      const parsed = read.map(({ row, values }): Line => {
        const text = String(values.Skor || '').trim().replace(',', '.');
        return { row, nip: digits(values.NIP), namaExcel: String(values.Nama || '').trim(), skor: text && Number.isFinite(Number(text)) ? Number(text) : null, idPegawai: null, namaPegawai: '', idSkpTpp: null, warning: '', error: '', saved: false };
      });
      if (!parsed.length) throw new Error('Berkas Excel tidak berisi data.');
      if (parsed.length > MAX_ROWS) throw new Error(`Maksimal ${MAX_ROWS} baris dalam satu kali impor.`);
      const checked = await runLimited(parsed, 5, check);
      setLines(checked.map(line => line.nip && checked.filter(other => other.nip === line.nip).length > 1 ? { ...line, error: `NIP duplikat di dalam berkas. ${line.error}`.trim() } : line));
    } catch (error) { toastError(error, 'Gagal membaca berkas Excel'); } finally { setBusy(false); }
  };

  const ready = (lines || []).filter(line => !line.error && !line.saved);
  const bad = (lines || []).filter(line => line.error).length;
  const saved = (lines || []).filter(line => line.saved).length;
  const save = async () => {
    if (!lines) return;
    setBusy(true);
    const next = [...lines];
    let count = 0;
    for (const [index, line] of lines.entries()) {
      if (line.error || line.saved) continue;
      try {
        await adminApi({ path: '/absensi/skor-skp', method: 'POST', payload: { idPegawai: line.idPegawai, tahun: year, skp: line.skor, idSkpTpp: line.idSkpTpp } });
        next[index] = { ...line, saved: true };
        count += 1;
      } catch (error) { next[index] = { ...line, error: errorMessage(error, 'Data gagal disimpan oleh server.') }; }
    }
    setLines(next);
    setBusy(false);
    if (count) { toast(`${count} data Skor SKP berhasil diimpor.`); onDone(); }
    if (next.every(line => line.saved)) onClose();
  };

  const tabs = [['Pilih File', !lines, !!lines], ['Preview & Konfirmasi', !!lines, false]] as const;
  const counters = [['Total Baris', lines?.length || 0, 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900/30 dark:text-slate-300'], ['Pegawai Ditemukan', (lines || []).filter(line => line.idPegawai).length, 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-300'], ['Siap Diimpor', ready.length, 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300'], ['Bermasalah', bad, 'border-red-300 bg-red-100 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300']] as const;
  return (
    <Modal open persistent size="2xl" title="Import Skor SKP dari Excel" onClose={() => { if (!busy) onClose(); }} footer={<div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <Button variant="ghost" color="secondary" disabled={busy} onClick={onClose}>Batal</Button>
      {lines ? <><Button variant="outline" icon="arrow-left" disabled={busy} onClick={() => setLines(null)}>Ganti File</Button><Button icon="database-import-outline" loading={busy} disabled={!ready.length} onClick={() => void save()}>Import {ready.length} Data</Button></> : <Button icon="table-eye" loading={busy} disabled={!file} onClick={() => void preview()}>Preview Data</Button>}
    </div>}>
      <div className="space-y-5">
        <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/70 dark:bg-emerald-950/25 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300"><Icon name="microsoft-excel" size="xl" /></span><div><p className="text-sm font-semibold text-slate-900 dark:text-white">Import Skor SKP Tahun {year}</p><p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">File dibaca langsung di browser dan tidak diunggah ke server. NIP digunakan untuk mencocokkan pegawai.</p></div></div>
          <span className="inline-flex w-fit shrink-0 items-center rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 shadow-sm dark:bg-slate-800 dark:text-emerald-300">Periode {year}</span>
        </div>
        <div className="grid grid-cols-2 gap-2">{tabs.map(([label, active, done], index) => <div key={label} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${active ? 'border-primary-200 bg-primary-50 text-primary-700 dark:border-primary-900 dark:bg-primary-950/30 dark:text-primary-300' : done ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300' : 'border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400'}`}><span className="flex h-6 w-6 items-center justify-center rounded-full bg-current/10">{done ? '✓' : index + 1}</span> {label}</div>)}</div>
        {!lines ? <>
          <section className="flex flex-col gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700 sm:flex-row sm:items-center sm:justify-between">
            <div><h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Format kolom Excel</h3><div className="mt-2 flex flex-wrap gap-2">{['NIP', 'Nama', 'Skor'].map((name, index) => <span key={name} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200"><span className="text-primary-600">{index + 1}.</span> {name}</span>)}</div><p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">Gunakan format teks untuk kolom NIP agar seluruh 18 digit tetap utuh.</p></div>
            <Button variant="outline" size="sm" icon="download" loading={making} onClick={() => void template()}>Unduh Template</Button>
          </section>
          <FileDrop file={file} onChange={setFile} accept=".xlsx" maxMB={5} hint="Format .xlsx — maksimal 5 MB" />
        </> : <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{counters.map(([label, value, className]) => <div key={label} className={`rounded-xl border px-3 py-3 text-center ${className}`}><p className="text-xl font-bold">{value}</p><p className="mt-0.5 text-[11px] font-medium">{label}</p></div>)}</div>
          {bad > 0 && <div className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-100 px-3 py-2.5 text-xs text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"><Icon name="alert-circle" size="lg" className="shrink-0" /> Baris berwarna merah tidak akan diimpor. Perbaiki NIP atau skor pada file Excel, lalu lakukan preview ulang.</div>}
          <div className="hidden max-h-[420px] overflow-auto rounded-xl border border-slate-200 dark:border-slate-700 md:block">
            <table className="w-full min-w-max text-sm"><thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800"><tr>{['Baris', 'NIP', 'Nama di Excel', 'Pegawai di Database', 'Skor', 'Keterangan'].map(title => <th key={title} className={`border-b border-r border-slate-200 px-3 py-2.5 last:border-r-0 dark:border-slate-700 ${['Baris', 'Skor'].includes(title) ? 'text-center' : 'text-left'}`}>{title}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">{lines.map(line => { const state = lineState(line); return <tr key={line.row} className={line.error || line.warning ? lineTone(line) : ''}><td className="px-3 py-2.5 text-center">{line.row}</td><td className="px-3 py-2.5 font-mono text-xs">{line.nip || '-'}</td><td className="px-3 py-2.5">{line.namaExcel || '-'}</td><td className="px-3 py-2.5 font-medium">{line.namaPegawai || '-'}</td><td className="px-3 py-2.5 text-center font-bold">{line.skor ?? '-'}</td><td className="max-w-xs whitespace-normal px-3 py-2.5 text-xs"><span className={`inline-flex items-start gap-1.5 ${state.className}`}><Icon name={state.icon} size="sm" className="mt-0.5 shrink-0" />{state.text}</span></td></tr>; })}</tbody></table>
          </div>
          <div className="space-y-2 md:hidden">{lines.map(line => { const state = lineState(line); return <article key={line.row} className={`rounded-xl border p-3 ${lineTone(line)}`}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-semibold">{line.namaPegawai || line.namaExcel || '-'}</p><p className="mt-0.5 font-mono text-xs opacity-75">NIP {line.nip || '-'}</p></div><span className="shrink-0 rounded-lg bg-white/70 px-2 py-1 text-xs font-bold shadow-sm dark:bg-slate-800/60">Skor {line.skor ?? '-'}</span></div><p className="mt-3 flex items-start gap-1.5 border-t border-current/10 pt-2 text-xs font-medium"><Icon name={state.icon} size="sm" className="mt-0.5 shrink-0" />{state.text}</p></article>; })}</div>
          {saved > 0 && <p className="text-xs text-emerald-700 dark:text-emerald-300">{saved} baris sudah tersimpan.</p>}
        </>}
      </div>
    </Modal>
  );
}
