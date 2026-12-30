import { useEffect, useState } from 'react';
import type { StaticData } from '../lib/staticData';
import { pegawaiSearchData } from '../lib/pegawaiData';
import { opdData, type OPD } from '../data/opd';

/** Data yang sudah pernah dimuat langsung tersedia di render pertama, tanpa kedip loading. */
export function useStaticData<T>(source: StaticData<T>, enabled = true): T | null {
  const [data, setData] = useState<T | null>(() => source.peek());

  useEffect(() => {
    if (!enabled || data) return;
    let active = true;
    void source.load().then(result => { if (active) setData(() => result); });
    return () => { active = false; };
  }, [source, enabled, data]);

  return enabled ? data : null;
}

// Elemen longgar: halaman juga menyimpan profil lengkap pegawai di state pilihan yang sama.
const NO_PEGAWAI: any[] = [];
const NO_OPD: OPD[] = [];

export function usePegawaiList(enabled = true) {
  const list = useStaticData(pegawaiSearchData, enabled);
  return { pegawaiList: list as any[] | null ?? NO_PEGAWAI, loadingPegawai: enabled && !list };
}

export function useOpdList(): OPD[] {
  return useStaticData(opdData) ?? NO_OPD;
}
