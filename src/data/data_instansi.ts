import { createStaticData, decodeRows } from '../lib/staticData';

interface LokasiInstansi {
  id: string;
  induk: boolean | null;
  lokasi: {
    id: string; kode: string; nama: string; alamat: string | null;
    latitude: number | null; longitude: number | null; radius: number | null;
    kota: { id: number; nama: string; propinsi: { id: number; nama: string } } | null;
  };
}
export interface DataInstansi {
  kode: string; nama: string;
  tipeSkpd?: string | null; gradeSkpd?: string | null; parentInstansi?: string | null;
  instansiTdd?: string | null; namaTdd?: string | null; nipTdd?: string | null; pangkatTdd?: string | null;
  jabatanAnggaran?: string | null; namaAnggaran?: string | null; nipAnggaran?: string | null; pangkatAnggaran?: string | null;
  radiusAbsensiMeter?: number | null; kodeSik?: string | null; tampilDashboard?: boolean; aktif?: boolean;
  lokasi?: LokasiInstansi[];
  [key: string]: any;
}

export const instansiData = createStaticData('/data/instansi.json', raw => decodeRows<DataInstansi>(raw));
