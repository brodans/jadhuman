import { createStaticData, decodeRows, type StaticData } from './staticData';

type PegawaiRecord = Record<string, any>;

const pegawaiDatabase = createStaticData<PegawaiRecord[]>('/data/pegawai.json', raw => decodeRows(raw));

export const loadPegawaiDatabase = pegawaiDatabase.load;

export function toPegawaiSearchList(records: PegawaiRecord[]) {
  return records
    .map(item => ({
      id: item?.id || item?.id_pegawai || '',
      nip: item?.nip || '',
      nama: item?.nama || '',
      nama_instansi: item?.nama_instansi || item?.unor || item?.nama_unit_kerja || '',
      kode_unor: item?.kode_unor || item?.unor || '',
      kode_instansi: item?.kode_instansi || '',
      jabatan: item?.nama_jabatan || item?.jabatan || '',
      opd: resolveOpdName(item) || item?.nama_instansi || item?.instansi || item?.unor || '',
    }))
    .filter(item => item.id && item.nama);
}


function normalizeOpdText(value: unknown): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function extractOpdFromName(name: string): string {
  const n = normalizeOpdText(name);
  if (!n) return '';
  // "Dinas Kesehatan (PKM ...)" / "Dinas Pendidikan (SDN ...)" / "(SMPN ...)" / "KORWIL ..."
  const m = n.match(/^(Dinas\s+Kesehatan)\s*\(/i);
  if (m) return 'Dinas Kesehatan';
  const m2 = n.match(/^(Dinas\s+Pendidikan)\b/i);
  if (m2) return 'Dinas Pendidikan';
  if (/^Dinas Pendidikan\b/i.test(n)) return 'Dinas Pendidikan';
  if (/^Dinas Kesehatan\b/i.test(n)) return 'Dinas Kesehatan';
  return n;
}

/**
 * Resolve the top-level OPD grouping name for a pegawai record.
 * This normalizes sub-units (Bagian, PKM, SDN/SMPN/Korwil, etc.) into their parent OPD.
 */
export function resolveOpdName(item: PegawaiRecord | null | undefined): string {
  if (!item) return '';

  const instansi = normalizeOpdText(item.instansi || item.nama_instansi || '');
  const kodeInstansi = normalizeOpdText(item.kode_instansi || '');
  const kodeUnor = normalizeOpdText(item.kode_unor || '');
  const kode = kodeInstansi || kodeUnor;

  // Status non-instansi
  if (kode.startsWith('00.')) {
    const n = instansi.toLowerCase();
    if (n.includes('pensiun')) return 'Pensiun';
    if (n.includes('meninggal')) return 'Meninggal';
    if (n.includes('mutasi')) return 'Mutasi Keluar';
    return instansi || 'Non-OPD';
  }

  // Sekretariat Daerah (all Bagian/sub-units)
  if (kode.startsWith('1.')) return 'Sekretariat Daerah';
  // Sekretariat DPRD
  if (kode.startsWith('2.')) return 'Sekretariat DPRD';

  // Pendidikan: Korwil (7.xx), SD (8.xx), SMPN (9.xx with Dinas Pendidikan name)
  if (kode.startsWith('7.') || kode.startsWith('8.')) return 'Dinas Pendidikan';
  if (kode.startsWith('9.')) {
    if (/dinas\s+kesehatan|pkm|puskesmas/i.test(instansi)) return 'Dinas Kesehatan';
    if (/dinas\s+pendidikan|sdn|smpn|korwil|sekolah/i.test(instansi)) return 'Dinas Pendidikan';
    // fallback: strip trailing unit marker like "(PPPK)" to get parent OPD name
    const base = instansi.replace(/\s*\([^)]*\)\s*$/, '').trim();
    if (base) return base;
    const byName = extractOpdFromName(instansi);
    if (byName) return byName;
  }

  // General case: use 2-segment parent code (X.YY.00.00.00)
  // Most OPDs are X.YY.00.00.00 (e.g. 5.06.00.00.00 Dinas Kesehatan)
  const parts = kode.split('.');
  if (parts.length >= 2 && /^\d+$/.test(parts[0]) && /^\d+$/.test(parts[1])) {
    const twoSeg = `${parts[0]}.${parts[1]}`;
    const isTopLevel = parts.length >= 5 && parts[2] === '00' && parts[3] === '00' && parts[4] === '00';
    if (isTopLevel) {
      // Normalize known sub-unit naming like "(Non PNS)" on top-level-like names
      const base = instansi.replace(/\s*\([^)]*\)\s*$/, '').trim();
      return base || extractOpdFromName(instansi) || instansi;
    }

    // Sub-unit under a Dinas/Badan/Kecamatan (e.g. 5.06.01.00.00)
    // Known 2-segment parents (for cases where unit name is too generic, e.g. "Sekolah")
    const knownParentByTwoSeg: Record<string, string> = {
      '5.09': 'Dinas Pendidikan',
      '5.06': 'Dinas Kesehatan',
    };
    if (knownParentByTwoSeg[twoSeg]) return knownParentByTwoSeg[twoSeg];

    // Strip trailing "(...)" to group sub-units like "Satpol PP (Non PNS)" under parent OPD
    const base = instansi.replace(/\s*\([^)]*\)\s*$/, '').trim();
    if (base && base !== instansi) return base;

    const byName = extractOpdFromName(instansi);
    if (byName && byName !== instansi) return byName;
    return base || instansi || '';
  }

  return instansi || '';
}


export function resolveOpdGroupFromCodeName(kode: string | null | undefined, nama: string | null | undefined): string {
  return resolveOpdName({ kode_instansi: kode || '', kode_unor: kode || '', instansi: nama || '', nama_instansi: nama || '' });
}

type PegawaiSearchRecord = ReturnType<typeof toPegawaiSearchList>[number];

let searchList: PegawaiSearchRecord[] | null = null;

/** Daftar ringkas untuk pencarian; dihitung sekali lalu dipakai bersama semua menu. */
export const pegawaiSearchData: StaticData<PegawaiSearchRecord[]> = {
  peek: () => {
    const records = pegawaiDatabase.peek();
    return searchList ??= records && toPegawaiSearchList(records);
  },
  load: async () => {
    const records = await pegawaiDatabase.load();
    return searchList ??= toPegawaiSearchList(records);
  },
};
