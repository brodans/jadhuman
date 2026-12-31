import { useState } from 'react';
import { scopedParams } from '../lib/lookups';
import { useScope } from '../lib/session';
import type { Row } from '../types';
import Icon from './Icon';
import LookupModal from './LookupModal';

const PEGAWAI_COLUMNS = [{ key: 'nip', title: 'NIP' }, { key: 'nama', title: 'Nama' }, { key: 'instansi', title: 'Instansi' }, { key: 'unor', title: 'Unit Kerja' }];

/** Pemilih satu pegawai; akun pegawai hanya melihat namanya sendiri. */
export default function PegawaiPicker({ value, own, onChange }: { value: Row | null; own?: boolean; onChange: (row: Row | null) => void }) {
  const scope = useScope();
  const [open, setOpen] = useState(false);
  if (own) {
    return (
      <div title="Laporan ini hanya menampilkan data Anda sendiri" className="flex h-[42px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 dark:border-slate-700 dark:bg-slate-900/40">
        <Icon name="account-lock-outline" size="lg" className="text-slate-400" />
        {scope.idPegawai ? <span className="min-w-0 flex-1 truncate text-sm text-slate-900 dark:text-white">{String(value?.nama || '-')} {!!value?.nip && <span className="text-slate-500">· {String(value.nip)}</span>}</span> : <span className="min-w-0 flex-1 truncate text-sm text-amber-600 dark:text-amber-400">Akun Anda belum terhubung ke data pegawai</span>}
      </div>
    );
  }
  return (
    <div className="relative">
      <button type="button" aria-label={value ? 'Ganti Pegawai' : 'Pilih Pegawai'} onClick={() => setOpen(true)} className="flex h-[42px] w-full items-center gap-2 rounded-lg border border-slate-300 bg-white pl-3 pr-10 text-left transition-colors hover:border-primary-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 dark:border-slate-600 dark:bg-slate-800">
        <Icon name={value ? 'account' : 'account-search-outline'} size="lg" className="text-slate-400 dark:text-slate-500" />
        {value ? <span className="min-w-0 flex-1 truncate text-sm text-slate-900 dark:text-white">{String(value.nama || '-')} <span className="text-slate-500 dark:text-slate-400">· {String(value.nip || '-')}</span></span> : <span className="min-w-0 flex-1 truncate text-sm text-slate-400 dark:text-slate-500">Cari berdasarkan nama atau NIP</span>}
      </button>
      {value ? <button type="button" aria-label="Hapus" onClick={() => onChange(null)} className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-500 dark:hover:bg-slate-700"><Icon name="close" size="lg" /></button>
        : <Icon name="chevron-right" size="lg" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" />}
      <LookupModal open={open} title="Pilih Pegawai" endpoint="/pegawai" columns={PEGAWAI_COLUMNS} params={scopedParams('/pegawai', {}, scope)} searchPlaceholder="Cari berdasarkan nama atau NIP" onSelect={onChange} onClose={() => setOpen(false)} />
    </div>
  );
}
