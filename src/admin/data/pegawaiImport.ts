import { adminApi, errorMessage, listRows, lookupRows, runLimited, unwrap } from '../lib/api';
import { downloadTemplate, readSheet } from '../lib/excel';
import type { Row, SheetError, SheetImport } from '../types';

const HEADERS = ['NIP', 'NAMA', 'INSTANSI', 'UNIT KERJA', 'LOKASI', 'ROLE JAM KERJA'];
const clean = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim();
const same = (value: unknown) => clean(value).toUpperCase();
const indexBy = (rows: Row[], keyOf: (row: Row) => string) => {
  const index = new Map<string, Row>();
  for (const row of rows) { const key = keyOf(row); if (key && !index.has(key)) index.set(key, row); }
  return index;
};
const byName = (rows: Row[]) => indexBy(rows, row => same(row.nama));

async function registeredNips(nips: string[]): Promise<Set<string>> {
  const found = await runLimited([...new Set(nips.filter(Boolean))], 5, async nip => {
    const { items } = await listRows('/pegawai', { q: nip, pageNumber: 1, pageSize: 5 });
    return items.some(item => clean(item.nip) === nip) ? nip : '';
  });
  return new Set(found.filter(Boolean));
}

/** Impor pegawai baru: nama instansi, unit kerja, lokasi, dan role jam kerja dicocokkan dengan data master. */
export const PEGAWAI_IMPORT: SheetImport = {
  columns: [{ key: 'nip', title: 'NIP' }, { key: 'nama', title: 'Nama' }, { key: 'instansi', title: 'Instansi' }, { key: 'unitKerja', title: 'Unit Kerja' }, { key: 'lokasi', title: 'Lokasi' }, { key: 'roleJamKerja', title: 'Role Jam Kerja' }],
  template: () => downloadTemplate('template_import_pegawai', HEADERS, 'Pegawai'),
  async preview(file) {
    const lines = (await readSheet(file, HEADERS, ['NIP', 'NAMA'])).map(({ row, values }) => ({ row, nip: clean(values.NIP), nama: clean(values.NAMA), instansi: clean(values.INSTANSI), unitKerja: clean(values['UNIT KERJA']), lokasi: clean(values.LOKASI), roleJamKerja: clean(values['ROLE JAM KERJA']) }));
    const [offices, units, places, shifts, registered] = await Promise.all([lookupRows('/instansi'), lookupRows('/unit-organisasi-kerja'), lookupRows('/lokasi'), lookupRows('/role-jam-kerja'), registeredNips(lines.map(line => line.nip))]);
    const officeIndex = byName(offices);
    const unitIndex = indexBy(units, row => `${same(row.kodeInstansi)}|${same(row.nama)}`);
    const placeIndex = byName(places);
    const shiftIndex = byName(shifts);
    const data: Row[] = [];
    const errors: SheetError[] = [];
    const seen = new Set<string>();
    for (const line of lines) {
      const problems: string[] = [];
      if (!line.nip) problems.push('NIP kosong');
      else if (registered.has(line.nip)) problems.push(`NIP ${line.nip} sudah terdaftar`);
      else if (seen.has(line.nip)) problems.push(`NIP ${line.nip} ganda di dalam berkas`);
      seen.add(line.nip);
      if (!line.nama) problems.push('Nama kosong');
      const office = officeIndex.get(same(line.instansi));
      if (!line.instansi) problems.push('Instansi kosong');
      else if (!office) problems.push(`Instansi "${line.instansi}" tidak ditemukan`);
      const unit = office && unitIndex.get(`${same(office.kode)}|${same(line.unitKerja)}`);
      if (!line.unitKerja) problems.push('Unit Kerja kosong');
      else if (office && !unit) problems.push(`Unit Kerja "${line.unitKerja}" tidak ada pada instansi tersebut`);
      const place = placeIndex.get(same(line.lokasi));
      if (!line.lokasi) problems.push('Lokasi kosong');
      else if (!place) problems.push(`Lokasi "${line.lokasi}" tidak ditemukan`);
      const shift = shiftIndex.get(same(line.roleJamKerja));
      if (!line.roleJamKerja) problems.push('Role Jam Kerja kosong');
      else if (!shift) problems.push(`Role Jam Kerja "${line.roleJamKerja}" tidak ditemukan`);
      if (problems.length || !office || !unit || !place || !shift) errors.push({ ...line, message: problems.join('; ') });
      else data.push({ ...line, kodeInstansi: String(office.kode), kodeUnor: String(unit.kode), idLokasi: String(place.id), idRoleJamKerja: String(shift.id) });
    }
    return { data, errors, totalRows: lines.length };
  },
  async save(rows) {
    const tglMulai = `${new Date().toISOString().slice(0, 10)}T00:00:00Z`;
    const errors: SheetError[] = [];
    let successCount = 0;
    const post = (path: string, payload: Row) => adminApi({ path, method: 'POST', payload });
    for (const { row, nip, nama, kodeInstansi, kodeUnor, idLokasi, idRoleJamKerja } of rows) {
      try {
        const idPegawai = String(unwrap(await post('/pegawai', { nip, nama, aktif: true, kodeInstansi, kodeUnor, idRoleJamKerja })).id || '');
        if (!idPegawai) throw new Error('Server tidak mengembalikan id pegawai');
        await Promise.all([post('/pegawai-unit-kerja-histori', { idPegawai, tglMulai, kodeUnor, idLokasi }), post('/pegawai-role-jam-kerja-histori', { idPegawai, tglMulai, idRoleJamKerja })]);
        successCount += 1;
      } catch (error) { errors.push({ row: Number(row), nip, nama, message: errorMessage(error, 'Gagal disimpan') }); }
    }
    return { successCount, errors };
  },
};
